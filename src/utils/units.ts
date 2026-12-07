import { UnitSystem } from '../types/engineering';

export interface UnitConverters {
  lengthLabel: string;
  smallLengthLabel: string;
  forceLabel: string;
  momentLabel: string;
  stressLabel: string;
  massLabel: string;
  areaLabel: string;
  speedLabel: string;
  deflectionLabel: string;
  formatLength: (meters: number, decimals?: number) => string;
  convertLength: (meters: number) => number;
  convertForce: (newtons: number) => number;
  convertMoment: (newtonMeters: number) => number;
  convertStress: (mpa: number) => number;
  convertMass: (kg: number) => number;
  convertArea: (m2: number) => number;
  convertSpeed: (ms: number) => number;
  convertDeflection: (meters: number) => number;
}

export function getUnitConverters(system: UnitSystem): UnitConverters {
  if (system === 'IMPERIAL') {
    return {
      lengthLabel: 'ft',
      smallLengthLabel: 'in',
      forceLabel: 'kip',
      momentLabel: 'kip·ft',
      stressLabel: 'ksi',
      massLabel: 'lb',
      areaLabel: 'ft²',
      speedLabel: 'kt',
      deflectionLabel: 'in',
      convertLength: (m) => m * 3.28084,
      formatLength: (m, d = 2) => `${(m * 3.28084).toFixed(d)} ft`,
      convertForce: (n) => (n / 1000) * 0.224809, // kN -> kip
      convertMoment: (nm) => (nm / 1000) * 0.737562, // kNm -> kip-ft
      convertStress: (mpa) => mpa * 0.145038, // MPa -> ksi
      convertMass: (kg) => kg * 2.20462,
      convertArea: (m2) => m2 * 10.7639,
      convertSpeed: (ms) => ms * 1.94384,
      convertDeflection: (m) => m * 39.3701,
    };
  }

  return {
    lengthLabel: 'm',
    smallLengthLabel: 'mm',
    forceLabel: 'kN',
    momentLabel: 'kN·m',
    stressLabel: 'MPa',
    massLabel: 'kg',
    areaLabel: 'm²',
    speedLabel: 'm/s',
    deflectionLabel: 'm',
    convertLength: (m) => m,
    formatLength: (m, d = 2) => `${m.toFixed(d)} m`,
    convertForce: (n) => n / 1000,
    convertMoment: (nm) => nm / 1000,
    convertStress: (mpa) => mpa,
    convertMass: (kg) => kg,
    convertArea: (m2) => m2,
    convertSpeed: (ms) => ms,
    convertDeflection: (m) => m,
  };
}
