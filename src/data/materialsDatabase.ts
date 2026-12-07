import { MaterialId, MaterialSpec } from '../types/engineering';

export const MATERIALS_DATABASE: Record<MaterialId, MaterialSpec> = {
  'al-2024-t3': {
    id: 'al-2024-t3',
    name: 'Aluminum 2024-T3',
    category: 'Aluminum Alloy',
    constitutiveModel: 'isotropic',
    densityKgM3: 2780,
    youngsModulusGPa: 73.1,
    shearModulusGPa: 28.0,
    poissonRatio: 0.33,
    yieldStrengthMPa: 345,
    ultimateTensileStrengthMPa: 483,
    ultimateCompressiveStrengthMPa: 345,
    shearStrengthMPa: 283,
    allowableStressNotes: 'High fatigue & damage tolerance; standard for commercial lower wing skins.',
    colorHex: '#94a3b8',
  },
  'al-2024-t351': {
    id: 'al-2024-t351',
    name: 'Aluminum 2024-T351',
    category: 'Aluminum Alloy',
    constitutiveModel: 'isotropic',
    densityKgM3: 2780,
    youngsModulusGPa: 73.1,
    shearModulusGPa: 28.0,
    poissonRatio: 0.33,
    yieldStrengthMPa: 324,
    ultimateTensileStrengthMPa: 469,
    ultimateCompressiveStrengthMPa: 324,
    shearStrengthMPa: 283,
    allowableStressNotes: 'Stress-relieved plate alloy used in lower wing skins & spar tension caps.',
    colorHex: '#cbd5e1',
  },
  'al-7075-t6': {
    id: 'al-7075-t6',
    name: 'Aluminum 7075-T6',
    category: 'Aluminum Alloy',
    constitutiveModel: 'isotropic',
    densityKgM3: 2810,
    youngsModulusGPa: 71.7,
    shearModulusGPa: 26.9,
    poissonRatio: 0.33,
    yieldStrengthMPa: 503,
    ultimateTensileStrengthMPa: 572,
    ultimateCompressiveStrengthMPa: 503,
    shearStrengthMPa: 331,
    allowableStressNotes: 'High-strength Al-Zn alloy; standard for upper wing skins, stringers, and ribs.',
    colorHex: '#64748b',
  },
  'al-7050-t7451': {
    id: 'al-7050-t7451',
    name: 'Aluminum 7050-T7451',
    category: 'Aluminum Alloy',
    constitutiveModel: 'isotropic',
    densityKgM3: 2830,
    youngsModulusGPa: 71.7,
    shearModulusGPa: 26.9,
    poissonRatio: 0.33,
    yieldStrengthMPa: 469,
    ultimateTensileStrengthMPa: 524,
    ultimateCompressiveStrengthMPa: 469,
    shearStrengthMPa: 303,
    allowableStressNotes: 'Thick-plate SCC-resistant alloy; widely used in machined wing spars and bulkhead ribs.',
    colorHex: '#475569',
  },
  'ti-6al-4v': {
    id: 'ti-6al-4v',
    name: 'Titanium Ti-6Al-4V (Annealed)',
    category: 'Titanium Alloy',
    constitutiveModel: 'isotropic',
    densityKgM3: 4430,
    youngsModulusGPa: 113.8,
    shearModulusGPa: 44.0,
    poissonRatio: 0.342,
    yieldStrengthMPa: 880,
    ultimateTensileStrengthMPa: 950,
    ultimateCompressiveStrengthMPa: 970,
    shearStrengthMPa: 550,
    allowableStressNotes: 'High strength-to-weight & CFRP galvanic compatibility; used in root lugs & pylons.',
    colorHex: '#a78bfa',
  },
  'cfrp-ud': {
    id: 'cfrp-ud',
    name: 'CFRP Aerospace Laminate (AS4/8552)',
    category: 'Composite Laminate',
    constitutiveModel: 'orthotropic',
    densityKgM3: 1580,
    youngsModulusGPa: 135.0, // Longitudinal E1 (0-deg dominant layup)
    transverseModulusGPa: 9.5, // Transverse E2
    shearModulusGPa: 5.2, // In-plane G12 (notice non-isotropic G != E/(2*(1+nu)))
    poissonRatio: 0.30, // nu12
    yieldStrengthMPa: null, // Composites exhibit linear-elastic brittle behavior prior to ply failure
    ultimateTensileStrengthMPa: 1450, // X_t along primary spar/skin fiber axis (layup-averaged effective)
    ultimateCompressiveStrengthMPa: 1050, // X_c (compression-after-impact / microbuckling knockdown)
    shearStrengthMPa: 92, // S_12 in-plane shear strength
    transverseTensileStrengthMPa: 64, // Y_t matrix transverse tensile strength
    allowableStressNotes:
      'Orthotropic laminate: E1=135 GPa, E2=9.5 GPa, G12=5.2 GPa. Evaluated via directional strain & Tsai-Hill criterion rather than isotropic von Mises yield.',
    colorHex: '#1e293b',
  },
  'gfrp-quasi': {
    id: 'gfrp-quasi',
    name: 'GFRP E-Glass / Epoxy Laminate',
    category: 'Composite Laminate',
    constitutiveModel: 'orthotropic',
    densityKgM3: 1920,
    youngsModulusGPa: 38.0, // E1
    transverseModulusGPa: 10.5, // E2
    shearModulusGPa: 4.1, // G12
    poissonRatio: 0.28,
    yieldStrengthMPa: null,
    ultimateTensileStrengthMPa: 780,
    ultimateCompressiveStrengthMPa: 520,
    shearStrengthMPa: 65,
    transverseTensileStrengthMPa: 42,
    allowableStressNotes:
      'Orthotropic glass-fiber laminate used in secondary fairings, leading edges, and lightly loaded panels. Evaluated with orthotropic strength ratios.',
    colorHex: '#38bdf8',
  },
};

export const MATERIALS_LIST: MaterialSpec[] = Object.values(MATERIALS_DATABASE);
