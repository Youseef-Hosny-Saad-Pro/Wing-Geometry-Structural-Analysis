# AeroWing Studio

**Interactive 3D Commercial Aircraft Wing Structural Analysis, Aerodynamic Loading & CAD Design Workbench**

[![Owner & Developer](https://img.shields.io/badge/Owner%20%26%20Developer-Eng.%20Yosef%20Hosny%20Saad-0ea5e9?style=flat-square)](#author--ownership)
[![TypeScript](https://img.shields.io/badge/TypeScript-7.0-3178c6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-19-149eca?style=flat-square&logo=react&logoColor=white)](https://react.dev/)
[![Three.js](https://img.shields.io/badge/Three.js-WebGL%203D-000000?style=flat-square&logo=threedotjs&logoColor=white)](https://threejs.org/)
[![Vite](https://img.shields.io/badge/Vite-8-646cff?style=flat-square&logo=vite&logoColor=white)](https://vite.dev/)
[![License: MIT](https://img.shields.io/badge/License-MIT-10b981?style=flat-square)](LICENSE)

**AeroWing Studio** is a browser-based aerospace structural engineering workstation built with **Three.js**, **React**, **TypeScript**, **Chart.js**, **Tailwind CSS**, and **jsPDF**. Centered on the **Boeing 737-800** and nine additional commercial airliners, it couples an interactive 3D wing-box CAD assembly with a live Euler-Bernoulli structural solver, spar cross-section calculator, multi-aircraft comparative benchmark suite, and analytical mathematical verification engine.

---

## Visual Showcase

### 1. 3D Wing Box Workbench & Shear Force Diagram (SFD)
Interactive Three.js assembly showing the swept/dihedral wing box, fuselage root stub, internal spars, ribs with lightening holes, stringers, integral fuel bay, engine pylon/nacelle, synchronized spanwise cutting plane, and live SFD plot.

![3D Wing Workbench and Shear Force Diagram](docs/screenshots/01-3d-workbench.png)

### 2. +2.5g Limit Maneuver — 3D Bending Stress Heatmap, Lift Vectors & BMD
Real-time structural response under Positive Limit Maneuver (+2.5g) with 3D bending stress color mapping (`σ`), elliptical lift vector field, exaggerated upward wing deflection compared against an undeformed ghost wireframe, and updated Bending Moment Diagram (`BMD`).

![Positive 2.5g Limit Maneuver Stress Heatmap and BMD](docs/screenshots/02-maneuver-stress-bmd.png)

### 3. 2D Spar Cross-Section & Neutral Axis Stress Profile
Dedicated structural section viewport supporting **I-Beam**, **C-Channel**, **Hat Section**, **Box Beam**, and **Built-Up Spar** profiles with closed-form calculation of area ($A$), neutral axis height ($\bar{z}$), second moment of area ($I_{xx}$), section moduli ($S_{\text{top}}, S_{\text{bot}}$), torsional constant ($J$), and web shear stress ($VQ/It$).

![Spar Cross-Section and Bending Stress Distribution](docs/screenshots/03-spar-cross-section.png)

### 4. Comparative Commercial Fleet Study
Side-by-side multi-aircraft comparison across published manufacturer specifications and calculated structural responses—featuring a true-scale semi-span planform overlay, dual-axis root moment & tip deflection comparison, and spanwise von Mises stress curves.

![Comparative Commercial Aircraft Fleet Study](docs/screenshots/04-compare-fleet.png)

---

## Key Capabilities

- **Interactive 3D CAD Wing Assembly (`Three.js`)**:
  - 6 visualization modes: `Complete Wing`, `External Aero`, `Internal Structure`, `Transparent Root`, `Wireframe`, and `Isolate Selected`.
  - Hierarchical CAD Component Tree with per-component visibility, opacity, raycast selection, rib inspector, exploded-view slider, and Perspective/Orthographic camera switching (`iso`, `top`, `front`, `root`, `tip`).
  - Live 3D surface heatmaps for Bending Stress ($\sigma$), Shear Stress ($\tau$), Safety Factor, and Aerodynamic Lift intensity, plus toggleable lift vectors, undeformed wireframe ghost, and dimension annotations.
- **Pure Decoupled Engineering & Structural Solver**:
  - **101-station Euler-Bernoulli cantilever beam solver** with exact static equilibrium, numerical shear $V(y)$ and bending moment $M(y)$ integration, torsion moment $T(y)$, bending/shear/von Mises stress, and double-integration wing deflection $w(y)$.
  - **5 Spanwise Lift Distributions**: Prandtl `Elliptical`, `Uniform`, `Trapezoidal`, `Chord-Proportional`, and `User-Defined Skew`, plus optional dynamic-pressure lift calculation ($\frac{1}{2}\rho V^2 S C_L$).
  - **7 FAR Part 25 Load Cases**: `1g Level Cruise`, `Positive Limit Maneuver (+2.5g)`, `Negative Limit Maneuver (-1.0g)`, `Discrete Vertical Gust (+3.15g)`, `Symmetrical Pull-Up (+2.0g)`, `Asymmetrical Rolling Maneuver`, and `Custom`.
  - **Aerospace Materials Library**: Isotropic alloys (`Al 2024-T3`, `Al 2024-T351`, `Al 7075-T6`, `Al 7050-T7451`, `Ti-6Al-4V`) with von Mises yield/ultimate criteria, and orthotropic composites (`CFRP Carbon/Epoxy`, `GFRP`) evaluated with transformed lamina stiffness and Tsai-Hill failure index.
- **10 Commercial Reference Aircraft with Data Provenance**:
  - `Boeing 737-800` (default), `Boeing 747-400`, `Boeing 777-300ER`, `Boeing 787-9 Dreamliner`, `Airbus A320neo`, `Airbus A330-300`, `Airbus A350-900 XWB`, `Airbus A380-800`, `Embraer E190-E2`, and `Airbus A220-300`.
  - Explicit provenance badges distinguishing **`Published`** manufacturer dimensions/weights from **`Est. Geom`** and **`Assumed`** internal structural modeling inputs.
- **9 Synchronized Analysis Diagrams (`Chart.js`)**:
  - `SFD`, `BMD`, `Deflection`, `Bending σ`, `Shear τ`, `Aero Lift`, `Mass Breakdown`, `Material Comparison`, and `Safety Factor` — bi-directionally synchronized with the 3D spanwise station cursor.
- **Live Analytical Verification & Unit Tests**:
  - Built-in **10-benchmark Verification workspace** checking closed-form cantilever formulas, concentrated engine relief jump equilibrium, $dV/dy = -w(y)$ & $dM/dy = -V(y)$ derivative identities, boundary conditions, and mesh refinement convergence.
- **Engineering Exports & Unit Conversion**:
  - Instant `SI (kN, m, MPa)` ↔ `Imperial (kip, ft, ksi)` unit switching, JSON configuration save/load, 101-station CSV export, 3D PNG snapshot, chart PNG downloads, and multi-page **PDF Engineering Reports** via `jsPDF`.

---

## Engineering & Mathematical Model

| Quantity | Governing Formulation |
| --- | --- |
| **Shear Force** | $V(y) = \int_y^{b/2} q_{\text{net}}(\xi)\,d\xi + \sum_{y_k \ge y} P_k$ |
| **Bending Moment** | $M(y) = \int_y^{b/2} V(\xi)\,d\xi$ |
| **Bending Stress** | $\sigma_i(y) = \dfrac{M(y)\,z_i\,E_i}{(EI)_{\text{eq}}(y)}$ |
| **Web Shear & Torsion** | $\tau_{\text{web}} = \dfrac{V Q}{I t}, \quad \tau_{\text{bredt}} = \dfrac{T}{2 A_m t_{\text{skin}}}$ |
| **Euler-Bernoulli Deflection** | $\dfrac{d^2 w}{dy^2} = \dfrac{M(y)}{(EI)_{\text{eq}}(y)}, \quad w(0) = w'(0) = 0$ |

> **Engineering Notice:** AeroWing Studio is an educational and preliminary conceptual structural design tool using simplified Euler-Bernoulli beam and closed wing-box approximations. It is **not** a certified aircraft structural substantiation or airworthiness compliance system.

---

## Getting Started

### Prerequisites
- **Node.js** `>= 20`
- **npm** `>= 10`

### Installation & Development

```bash
# Clone the repository
git clone https://github.com/<your-username>/aerowing-studio.git
cd aerowing-studio

# Install dependencies
npm install

# Start the local development server (http://localhost:3000)
npm run dev
```

### Verification, Type-Checking & Production Build

```bash
# Run the analytical & structural engineering unit test suite
npx tsx --test src/engineering/verification.test.ts

# Type-check with TypeScript
npm run lint

# Build production bundle
npm run build
```

---

## Project Structure

```text
├── docs/screenshots/              # README showcase screenshots
├── src/
│   ├── components/
│   │   ├── TopNavBar.tsx          # Workspace navigation, fleet/load selectors & SI/IMP toggle
│   │   ├── LeftSidebar.tsx        # Reference fleet, data provenance, geometry, CAD tree & materials
│   │   ├── WingViewport3D.tsx     # Three.js viewport wrapper, camera presets & 3D HUD controls
│   │   ├── SparSectionCanvas.tsx  # 2D SVG spar cross-section & stress profile analyzer
│   │   ├── RightSidebar.tsx       # Structural KPI summary & engineering parameter accordions
│   │   ├── BottomAnalysisPanel.tsx# 9 interactive Chart.js engineering diagrams
│   │   ├── CompareFleetView.tsx   # Multi-aircraft comparative planform & structural study
│   │   ├── VerificationView.tsx   # Live 10-benchmark analytical verification dashboard
│   │   └── ExportModal.tsx        # PDF, CSV, JSON & PNG export dialog
│   ├── engineering/
│   │   ├── aerodynamicLoads.ts    # Spanwise lift distributions & local wing geometry
│   │   ├── sectionProperties.ts   # Spar & multi-material closed wing-box section properties
│   │   ├── beamSolver.ts          # 101-station Euler-Bernoulli beam solver & mass estimator
│   │   ├── verificationSuite.ts   # 10 closed-form analytical & convergence benchmarks
│   │   ├── verification.test.ts   # Automated node:test unit test suite
│   │   └── defaultState.ts        # Aircraft-specific structural & CAD tree presets
│   ├── three/
│   │   ├── wingGeometryMath.ts    # Supercritical airfoil generator, sweep/dihedral transforms
│   │   └── WingSceneManager.ts    # Three.js scene graph, lighting, raycasting & heatmaps
│   ├── data/
│   │   ├── aircraftDatabase.ts    # 10 commercial airliners with provenance metadata
│   │   ├── materialsDatabase.ts   # Aerospace alloys & orthotropic composite properties
│   │   └── loadCases.ts           # FAR Part 25 flight load case presets
│   ├── types/engineering.ts       # Complete TypeScript domain interfaces
│   └── utils/
│       ├── exportUtils.ts         # PDF, CSV, JSON & PNG exporters
│       └── units.ts               # SI / Imperial unit conversion helpers
├── LICENSE
└── package.json
```

---

## Author & Ownership

**Owner & Lead Developer:** **Eng. Yosef Hosny Saad**

## License

This project is licensed under the **MIT License** — see the [LICENSE](LICENSE) file for details.
