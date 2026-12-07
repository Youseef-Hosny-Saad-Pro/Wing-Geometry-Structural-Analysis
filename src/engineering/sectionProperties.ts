import { MATERIALS_DATABASE } from '../data/materialsDatabase';
import {
  SectionPropertiesResult,
  SkinStringerParams,
  SparDesignParams,
} from '../types/engineering';

interface RectPart {
  width: number;
  height: number;
  zCenter: number; // relative to bottom of spar (0 to totalHeight)
  modularRatio: number; // E_part / E_ref
}

function integrateRectParts(parts: RectPart[], totalHeight: number): {
  area: number;
  centroidZ: number;
  izz: number;
  qMax: number;
} {
  let area = 0;
  let weightedZ = 0;
  for (const p of parts) {
    const a = p.width * p.height * p.modularRatio;
    area += a;
    weightedZ += a * p.zCenter;
  }
  const centroidZ = area > 0 ? weightedZ / area : totalHeight * 0.5;

  let izz = 0;
  let qAbove = 0;
  for (const p of parts) {
    const a = p.width * p.height * p.modularRatio;
    const iLocal = (p.width * p.modularRatio * Math.pow(p.height, 3)) / 12;
    const dz = p.zCenter - centroidZ;
    izz += iLocal + a * dz * dz;

    // First moment of area above neutral axis (z = centroidZ)
    const zBot = p.zCenter - p.height / 2;
    const zTop = p.zCenter + p.height / 2;
    if (zTop > centroidZ) {
      const clippedBot = Math.max(zBot, centroidZ);
      const clippedH = zTop - clippedBot;
      const clippedCenter = (zTop + clippedBot) / 2;
      qAbove += p.width * p.modularRatio * clippedH * (clippedCenter - centroidZ);
    }
  }

  return { area, centroidZ, izz, qMax: qAbove };
}

/**
 * Compute analytical cross-sectional properties for a single spar of given local depth.
 */
export function computeSingleSparProperties(
  spar: SparDesignParams,
  localAirfoilThicknessM: number
): SectionPropertiesResult {
  const mat = MATERIALS_DATABASE[spar.materialId];
  const hTotal = Math.max(0.06, localAirfoilThicknessM * spar.webHeightScale);
  const tw = Math.max(0.002, spar.webThicknessMm / 1000);
  const bTop = Math.max(0.02, spar.upperCapWidthMm / 1000);
  const tTop = Math.min(hTotal * 0.35, Math.max(0.002, spar.upperCapThicknessMm / 1000));
  const bBot = Math.max(0.02, spar.lowerCapWidthMm / 1000);
  const tBot = Math.min(hTotal * 0.35, Math.max(0.002, spar.lowerCapThicknessMm / 1000));
  const hWeb = Math.max(0.01, hTotal - tTop - tBot);

  const parts: RectPart[] = [];

  if (spar.profile === 'i-beam' || spar.profile === 'c-channel') {
    // Lower cap, web (1 web), upper cap
    parts.push({ width: bBot, height: tBot, zCenter: tBot / 2, modularRatio: 1 });
    parts.push({ width: tw, height: hWeb, zCenter: tBot + hWeb / 2, modularRatio: 1 });
    parts.push({ width: bTop, height: tTop, zCenter: hTotal - tTop / 2, modularRatio: 1 });
  } else if (spar.profile === 'box-beam') {
    // Twin webs + full upper/lower caps
    parts.push({ width: bBot, height: tBot, zCenter: tBot / 2, modularRatio: 1 });
    parts.push({ width: tw, height: hWeb, zCenter: tBot + hWeb / 2, modularRatio: 1 });
    parts.push({ width: tw, height: hWeb, zCenter: tBot + hWeb / 2, modularRatio: 1 });
    parts.push({ width: bTop, height: tTop, zCenter: hTotal - tTop / 2, modularRatio: 1 });
  } else if (spar.profile === 'hat-section') {
    // Twin angled-approximated webs + top crown + split lower flanges
    parts.push({ width: bBot, height: tBot, zCenter: tBot / 2, modularRatio: 1 });
    parts.push({ width: tw, height: hWeb, zCenter: tBot + hWeb / 2, modularRatio: 1 });
    parts.push({ width: tw, height: hWeb, zCenter: tBot + hWeb / 2, modularRatio: 1 });
    parts.push({ width: bTop * 0.72, height: tTop, zCenter: hTotal - tTop / 2, modularRatio: 1 });
  } else {
    // built-up spar: heavy cap angles + web + mid-web stiffener bead
    parts.push({ width: bBot * 1.12, height: tBot * 1.1, zCenter: (tBot * 1.1) / 2, modularRatio: 1 });
    parts.push({
      width: tw,
      height: Math.max(0.01, hTotal - tTop * 1.1 - tBot * 1.1),
      zCenter: tBot * 1.1 + (hTotal - tTop * 1.1 - tBot * 1.1) / 2,
      modularRatio: 1,
    });
    parts.push({
      width: bTop * 1.12,
      height: tTop * 1.1,
      zCenter: hTotal - (tTop * 1.1) / 2,
      modularRatio: 1,
    });
  }

  const { area, centroidZ, izz, qMax } = integrateRectParts(parts, hTotal);
  const cTop = Math.max(0.01, hTotal - centroidZ);
  const cBot = Math.max(0.01, centroidZ);
  const effectiveTw = spar.profile === 'box-beam' || spar.profile === 'hat-section' ? tw * 2 : tw;

  // Torsional constant J
  let jM4 = 0;
  let enclosedArea = 0;
  if (spar.profile === 'box-beam') {
    const bMean = Math.max(0.02, (bTop + bBot) / 2 - tw);
    const hMean = Math.max(0.02, hTotal - (tTop + tBot) / 2);
    enclosedArea = bMean * hMean;
    const contourIntegral = bMean / tTop + bMean / tBot + (2 * hMean) / tw;
    jM4 = (4 * enclosedArea * enclosedArea) / Math.max(1e-6, contourIntegral);
  } else {
    // Open thin-walled approximation J = (1/3) sum(b * t^3)
    jM4 =
      (bTop * Math.pow(tTop, 3) + bBot * Math.pow(tBot, 3) + hWeb * Math.pow(tw, 3)) / 3;
  }

  const polarMomentIpM4 = izz + (Math.pow(Math.max(bTop, bBot), 3) * (tTop + tBot)) / 12;

  return {
    areaM2: area,
    centroidZM: centroidZ,
    izzM4: izz,
    sectionModulusTopM3: izz / cTop,
    sectionModulusBotM3: izz / cBot,
    qMaxM3: qMax,
    torsionalConstantJM4: jM4,
    polarMomentIpM4,
    webThicknessM: effectiveTw,
    heightM: hTotal,
    massPerUnitLengthKgM: area * mat.densityKgM3,
    enclosedBoxAreaM2: enclosedArea,
  };
}

/**
 * Compute full multi-material wing-box section properties at a spanwise station.
 * Uses transformed-section modular ratios E_i / E_ref relative to spar modulus.
 */
export function computeWingBoxSectionProperties(
  localChordM: number,
  localThicknessM: number,
  eta: number,
  spar: SparDesignParams,
  skinStringer: SkinStringerParams
): SectionPropertiesResult {
  const sparMat = MATERIALS_DATABASE[spar.materialId];
  const upMat = MATERIALS_DATABASE[skinStringer.upperSkinMaterialId];
  const loMat = MATERIALS_DATABASE[skinStringer.lowerSkinMaterialId];
  const strMat = MATERIALS_DATABASE[skinStringer.stringerMaterialId];

  const eRef = sparMat.youngsModulusGPa;
  const nUp = upMat.youngsModulusGPa / eRef;
  const nLo = loMat.youngsModulusGPa / eRef;
  const nStr = strMat.youngsModulusGPa / eRef;

  // Taper structural gauges gently toward tip (realistic aerospace tapering, min 45% at tip)
  const taperScale = 1 - 0.52 * Math.pow(eta, 1.15);

  const boxWidth = Math.max(
    0.15,
    Math.abs(spar.rearSparChordFrac - spar.frontSparChordFrac) * localChordM
  );
  const hTotal = Math.max(0.06, localThicknessM * spar.webHeightScale);

  const tSkinUp = Math.max(0.0018, (skinStringer.upperSkinThicknessMm / 1000) * taperScale);
  const tSkinLo = Math.max(0.0018, (skinStringer.lowerSkinThicknessMm / 1000) * taperScale);

  const tw = Math.max(0.0025, (spar.webThicknessMm / 1000) * taperScale);
  const bCapTop = Math.max(0.03, (spar.upperCapWidthMm / 1000) * (0.65 + 0.35 * (1 - eta)));
  const tCapTop = Math.min(hTotal * 0.3, Math.max(0.003, (spar.upperCapThicknessMm / 1000) * taperScale));
  const bCapBot = Math.max(0.03, (spar.lowerCapWidthMm / 1000) * (0.65 + 0.35 * (1 - eta)));
  const tCapBot = Math.min(hTotal * 0.3, Math.max(0.003, (spar.lowerCapThicknessMm / 1000) * taperScale));

  const parts: RectPart[] = [];

  // Active spars (2 or 3, with intermediate spar fading out past 65% span on 3-spar wings)
  const activeSpars = spar.sparCount === 3 && eta < 0.65 ? 3 : 2;
  const hWeb = Math.max(0.01, hTotal - tCapTop - tCapBot);
  const webMultiplier = spar.profile === 'box-beam' || spar.profile === 'hat-section' ? 2 : 1;

  for (let s = 0; s < activeSpars; s++) {
    parts.push({ width: bCapBot, height: tCapBot, zCenter: tSkinLo + tCapBot / 2, modularRatio: 1 });
    parts.push({
      width: tw * webMultiplier,
      height: hWeb,
      zCenter: tSkinLo + tCapBot + hWeb / 2,
      modularRatio: 1,
    });
    parts.push({
      width: bCapTop,
      height: tCapTop,
      zCenter: hTotal - tSkinUp - tCapTop / 2,
      modularRatio: 1,
    });
  }

  // Upper & lower wing-box skins
  parts.push({
    width: boxWidth,
    height: tSkinUp,
    zCenter: hTotal - tSkinUp / 2,
    modularRatio: nUp,
  });
  parts.push({
    width: boxWidth,
    height: tSkinLo,
    zCenter: tSkinLo / 2,
    modularRatio: nLo,
  });

  // Stringers (upper & lower, scaled by taper)
  const nActiveStringers = Math.max(2, Math.round(skinStringer.stringerCount * (1 - 0.45 * eta)));
  const nUpStr = Math.ceil(nActiveStringers / 2);
  const nLoStr = Math.floor(nActiveStringers / 2);
  const strH = Math.min(hTotal * 0.25, Math.max(0.012, skinStringer.stringerHeightMm / 1000));
  const strT = Math.max(0.0015, skinStringer.stringerThicknessMm / 1000);
  const strAreaPerOne =
    skinStringer.stringerProfile === 'hat-section'
      ? strH * strT * 2.4
      : skinStringer.stringerProfile === 'z-section'
      ? strH * strT * 1.8
      : strH * strT * 1.1;

  if (nUpStr > 0) {
    parts.push({
      width: (nUpStr * strAreaPerOne) / strH,
      height: strH,
      zCenter: Math.max(tSkinLo, hTotal - tSkinUp - strH / 2),
      modularRatio: nStr,
    });
  }
  if (nLoStr > 0) {
    parts.push({
      width: (nLoStr * strAreaPerOne) / strH,
      height: strH,
      zCenter: Math.min(hTotal - tSkinUp, tSkinLo + strH / 2),
      modularRatio: nStr,
    });
  }

  const { area, centroidZ, izz, qMax } = integrateRectParts(parts, hTotal);
  const cTop = Math.max(0.01, hTotal - centroidZ);
  const cBot = Math.max(0.01, centroidZ);

  // Closed wing-box Bredt-Batho torsional constant J
  const hMean = Math.max(0.03, hTotal - (tSkinUp + tSkinLo) / 2);
  const enclosedArea = boxWidth * hMean;
  const contourInt = boxWidth / tSkinUp + boxWidth / tSkinLo + (2 * hMean) / tw;
  const jM4 = (4 * enclosedArea * enclosedArea) / Math.max(1e-6, contourInt);

  // Physical mass per unit span (unweighted by modular ratio)
  const sparAreaPhysical = activeSpars * (bCapBot * tCapBot + bCapTop * tCapTop + tw * webMultiplier * hWeb);
  const upSkinArea = boxWidth * tSkinUp;
  const loSkinArea = boxWidth * tSkinLo;
  const strAreaTotal = nActiveStringers * strAreaPerOne;

  const massPerM =
    sparAreaPhysical * sparMat.densityKgM3 +
    upSkinArea * upMat.densityKgM3 +
    loSkinArea * loMat.densityKgM3 +
    strAreaTotal * strMat.densityKgM3;

  return {
    areaM2: area,
    centroidZM: centroidZ,
    izzM4: izz,
    sectionModulusTopM3: izz / cTop,
    sectionModulusBotM3: izz / cBot,
    qMaxM3: qMax,
    torsionalConstantJM4: jM4,
    polarMomentIpM4: izz + (Math.pow(boxWidth, 3) * (tSkinUp + tSkinLo)) / 12,
    webThicknessM: activeSpars * tw * webMultiplier,
    heightM: hTotal,
    massPerUnitLengthKgM: massPerM,
    enclosedBoxAreaM2: enclosedArea,
  };
}
