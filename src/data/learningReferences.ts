export type ReferenceTopicId = 'atmosphere' | 'cp-stall' | 'lifting-line' | 'boundary-cfd';

export interface ReferenceArticle {
  id: string;
  topic: ReferenceTopicId;
  topicLabel: string;
  title: string;
  authors: string;
  year: string;
  publication: string;
  equation: string;
  howUsedInAeroMatrix: string;
  keyTakeaway: string;
  codeModule: string;
  sourceLabel: string;
  sourceUrl: string;
}

export const REFERENCE_ARTICLES: ReferenceArticle[] = [
  {
    id: 'us-std-atm-1976',
    topic: 'atmosphere',
    topicLabel: 'Atmosphere & Compressibility',
    title: 'U.S. Standard Atmosphere, 1976 (NASA-TM-X-74335 / NOAA-S/T 76-1562)',
    authors: 'NOAA, NASA & U.S. Air Force',
    year: '1976',
    publication: 'U.S. Government Printing Office · ICAO Doc 7488 Alignment',
    equation: 'P = P₀ (T / T₀)^(g₀ / (R·L))   [h ≤ 11 km] · P = P₁₁ exp(−g₀(h − 11 km) / (R·T₁₁))   [11–20 km]',
    howUsedInAeroMatrix:
      'Drives computeISA(h) across the 0–11 km troposphere (L = 0.0065 K/m) and 11–20 km isothermal lower stratosphere (T₁₁ = 216.65 K) to compute air density ρ, static pressure P, and speed of sound a = √(γRT).',
    keyTakeaway:
      'Because pressure drops exponentially while temperature stops falling above 11 km, dynamic pressure q = ½ρV² and Reynolds number fall rapidly during climb even at fixed true airspeed.',
    codeModule: 'src/lib/aeroPhysics.ts → computeISA',
    sourceLabel: 'NASA NTRS Record (19770009539)',
    sourceUrl: 'https://ntrs.nasa.gov/citations/19770009539',
  },
  {
    id: 'sutherland-1893',
    topic: 'atmosphere',
    topicLabel: 'Atmosphere & Compressibility',
    title: 'The Viscosity of Gases and Molecular Force',
    authors: 'William Sutherland',
    year: '1893',
    publication: 'Philosophical Magazine, Series 5, Vol. 36, No. 223, pp. 507–531',
    equation: 'μ(T) = (1.458 × 10⁻⁶ · T^1.5) / (T + 110.4)   [Pa·s]',
    howUsedInAeroMatrix:
      'Evaluates air dynamic viscosity μ as a function of local ISA static temperature T so chord Reynolds number Re = ρVc/μ and Knudsen continuum guardrail Kn = (M/Re)√(γπ/2) remain physically coupled to altitude.',
    keyTakeaway:
      'Unlike liquids, gas viscosity decreases modestly in cold upper air (~20% drop from sea level to 11 km), meaning the ~70% density drop dominates the altitude decrease in Reynolds number.',
    codeModule: 'src/lib/aeroPhysics.ts → computeISA & computeDimensionlessAndGuardrails',
    sourceLabel: 'DOI: 10.1080/14786449308620508',
    sourceUrl: 'https://doi.org/10.1080/14786449308620508',
  },
  {
    id: 'prandtl-glauert-1928',
    topic: 'atmosphere',
    topicLabel: 'Atmosphere & Compressibility',
    title: 'The Effect of Compressibility on the Lift of an Aerofoil',
    authors: 'Hermann Glauert (following Ludwig Prandtl)',
    year: '1928',
    publication: 'Proceedings of the Royal Society of London A, Vol. 118, No. 779, pp. 113–119',
    equation: 'Cp,corr = Cp,0 / √(1 − M∞²)   (0.30 < M∞ ≤ 0.70)',
    howUsedInAeroMatrix:
      'Scales incompressible surface pressure coefficients and thin-airfoil lift-curve slopes in computePrandtlGlauert and computeChordwiseCpAndLift while keeping raw physical Cp isolated from visual color-map clamping.',
    keyTakeaway:
      'Above Mach 0.30, air compressibility amplifies suction peaks by β⁻¹ = (1 − M²)⁻¹/²; beyond M ≈ 0.70, small-disturbance potential theory breaks down due to transonic shock waves.',
    codeModule: 'src/lib/aeroPhysics.ts → computePrandtlGlauert & applyPrandtlGlauertCp',
    sourceLabel: 'DOI: 10.1098/rspa.1928.0039',
    sourceUrl: 'https://doi.org/10.1098/rspa.1928.0039',
  },
  {
    id: 'abbott-vondoenhoff-naca824',
    topic: 'cp-stall',
    topicLabel: 'Airfoils & Stall Physics',
    title: 'Summary of Airfoil Data (NACA Report No. 824 / TR-824)',
    authors: 'Ira H. Abbott, Albert E. von Doenhoff & Louis S. Stivers Jr.',
    year: '1945',
    publication: 'National Advisory Committee for Aeronautics (NACA) Technical Report 824',
    equation: 'y_t = 5t (0.2969√x − 0.1260x − 0.3516x² + 0.2843x³ − 0.1015x⁴)',
    howUsedInAeroMatrix:
      'Provides the canonical NACA 4-digit geometry definition and Re = 3.0×10⁶ wind-tunnel polar benchmarks (Cl_max, Cd_min, α_0L, stall angle) validated in nacaBenchmarks.ts.',
    keyTakeaway:
      'Adding 2% camber (NACA 2412 vs. NACA 0012) shifts the zero-lift angle negative (α_0L ≈ −2.1°) and raises maximum lift without sacrificing attached-flow drag.',
    codeModule: 'src/data/nacaBenchmarks.ts → NACA_BENCHMARKS',
    sourceLabel: 'NASA NTRS Record (19930090976)',
    sourceUrl: 'https://ntrs.nasa.gov/citations/19930090976',
  },
  {
    id: 'drela-xfoil-1989',
    topic: 'cp-stall',
    topicLabel: 'Airfoils & Stall Physics',
    title: 'XFOIL: An Analysis and Design System for Low Reynolds Number Airfoils',
    authors: 'Mark Drela',
    year: '1989',
    publication: 'Low Reynolds Number Aerodynamics, Lecture Notes in Engineering, Vol. 54, Springer',
    equation: 'Cp(x/c) = 1 − (V_e / V∞)² · Coupled Linear-Vorticity Panel + e^N Transition',
    howUsedInAeroMatrix:
      'Supplies the digitized chordwise pressure Cp(x/c) validation stations (N_crit = 9) plotted as dashed reference curves in Module 02 to benchmark AeroMatrix’s surrogate Cp integration and Kutta trailing-edge closure.',
    keyTakeaway:
      'Comparing integrated Cp suction and compression directly tests whether leading-edge suction peaks and trailing-edge Kutta condition (ΔCp → 0 at x/c = 1) reproduce physical lift.',
    codeModule: 'src/data/nacaBenchmarks.ts & src/lib/aeroPhysics.ts → computeChordwiseCpAndLift',
    sourceLabel: 'MIT XFOIL Documentation',
    sourceUrl: 'https://web.mit.edu/drela/Public/web/xfoil/',
  },
  {
    id: 'kirchhoff-thwaites-stall',
    topic: 'cp-stall',
    topicLabel: 'Airfoils & Stall Physics',
    title: 'Approximate Calculation of the Laminar Boundary Layer & Kirchhoff Separated-Flow Lift',
    authors: 'Bryan Thwaites (1949) · Gustav Kirchhoff (1869) / Leishman-Beddoes Formulation',
    year: '1949',
    publication: 'The Aeronautical Quarterly, Vol. 1, pp. 245–280',
    equation: 'K_sep = ((1 + √(x_sep / c)) / 2)²   [CL = CL,lin · K_sep]',
    howUsedInAeroMatrix:
      'Models smooth trailing-edge separation progression x_sep/c ∈ [0.14, 1.0] past 82% of effective stall angle and scales attached linear lift via Kirchhoff’s analytical separation factor inside computeSeparationOnset.',
    keyTakeaway:
      'Stall on thick airfoils like NACA 2412 progresses upstream from the trailing edge toward the leading edge rather than collapsing instantaneously.',
    codeModule: 'src/lib/aeroPhysics.ts → computeSeparationOnset',
    sourceLabel: 'DOI: 10.1017/S0001925900000184',
    sourceUrl: 'https://doi.org/10.1017/S0001925900000184',
  },
  {
    id: 'prandtl-lifting-line-1921',
    topic: 'lifting-line',
    topicLabel: 'Finite Wing & Vortices',
    title: 'Applications of Modern Hydrodynamics to Aeronautics (NACA Report No. 116)',
    authors: 'Ludwig Prandtl',
    year: '1921',
    publication: 'NACA Technical Report No. 116 (translated from Göttingen lectures)',
    equation: 'α_i = CL / (π·e·AR) · ε = 2α_i · CDi = CL² / (π·e·AR) · Γ₀ = (2/π)·V∞·c̄·CL',
    howUsedInAeroMatrix:
      'Converts 2D airfoil section polars into 3D finite-wing lift slopes, induced drag CDi, Trefftz far-wake downwash angles ε, and elliptic spanwise circulation Γ(y) in computeFiniteWingAerodynamics.',
    keyTakeaway:
      'Tip vortices induce downward flow α_i across the wing, tilting the lift vector aft to create induced drag CDi—doubling Aspect Ratio AR halves induced drag at fixed CL.',
    codeModule: 'src/lib/aeroPhysics.ts → computeFiniteWingAerodynamics',
    sourceLabel: 'NASA NTRS Record (19930091178)',
    sourceUrl: 'https://ntrs.nasa.gov/citations/19930091178',
  },
  {
    id: 'helmbold-raymer-slope',
    topic: 'lifting-line',
    topicLabel: 'Finite Wing & Vortices',
    title: 'Low-Aspect-Ratio & Swept Finite-Wing Lift Curve Slope (Helmbold / Raymer)',
    authors: 'H. B. Helmbold (1942) · Daniel P. Raymer (2018)',
    year: '1942',
    publication: 'Jahrbuch der Deutschen Luftfahrtforschung / AIAA Education Series',
    equation: 'CLα = (2π·AR) / (2 + √(4 + (AR·β/η)² · (1 + tan²Λ / β²)))',
    howUsedInAeroMatrix:
      'Computes compressible, swept finite-wing lift slopes across subsonic low- and high-aspect-ratio aircraft (F-22, Boeing 787, Concorde) and blends smoothly into Ackeret supersonic theory above M = 0.7.',
    keyTakeaway:
      'Classical Prandtl lifting-line overpredicts lift on low-aspect-ratio fighter wings; the Helmbold-Diederich-Raymer formula captures tip-chord coupling and quarter-chord sweep Λ accurately.',
    codeModule: 'src/lib/aeroPhysics.ts → computeHelmboldLiftCurveSlopeRad',
    sourceLabel: 'NASA NTRS Low-AR Lifting Theory',
    sourceUrl: 'https://ntrs.nasa.gov/search?q=Helmbold%20aspect%20ratio%20lift%20slope',
  },
  {
    id: 'vatistas-katz-vortex',
    topic: 'lifting-line',
    topicLabel: 'Finite Wing & Vortices',
    title: 'Low-Speed Aerodynamics & Viscous Vortex Core Regularization',
    authors: 'Joseph Katz & Allen Plotkin (2001) · George H. Vatistas et al. (1991)',
    year: '1991',
    publication: 'Cambridge University Press / Experiments in Fluids, Vol. 11, pp. 73–76',
    equation: 'V_ind = (Γ / 4π) · [h / (h² + r_c²)] · (cos θ₁ − cos θ₂) · ê_n',
    howUsedInAeroMatrix:
      'Forms the Biot–Savart horseshoe vortex lattice and algebraic viscous-core damping factor h²/(h² + r_c²) inside FluidDynamics3D.ts, preventing 1/h singularities when streamlines pass close to wingtips or nacelles.',
    keyTakeaway:
      'Real vortex cores are smoothed by viscosity (solid-body rotation inside r < r_c), eliminating unphysical infinite velocities while preserving wingtip roll-up and downwash.',
    codeModule: 'src/engine/FluidDynamics3D.ts → evaluateVelocity',
    sourceLabel: 'DOI: 10.1007/BF00198434',
    sourceUrl: 'https://doi.org/10.1007/BF00198434',
  },
  {
    id: 'blasius-schlichting-cf',
    topic: 'boundary-cfd',
    topicLabel: 'Boundary Layers & LBM CFD',
    title: 'Boundary-Layer Theory: Blasius Similarity & Prandtl–Schlichting Friction Laws',
    authors: 'Heinrich Blasius (1908) · Hermann Schlichting',
    year: '1908',
    publication: 'Zeitschrift für Mathematik und Physik / NACA TM-1256 & Boundary-Layer Theory',
    equation: 'Cf,lam(x) = 0.664/√Re_x (Mean 1.328/√Re) · Cf,turb(x) = 0.0592/Re_x^0.2 (Mean 0.074/Re^0.2)',
    howUsedInAeroMatrix:
      'Computes local and plate-averaged skin-friction benchmarks in computeFlatPlateSkinFriction and integrates laminar-to-turbulent skin friction drag CD,f across top and bottom airfoil surfaces.',
    keyTakeaway:
      'Integrating the x⁻¹/² laminar shear stress from leading to trailing edge gives a plate-averaged Cf̄ that is exactly 2× the local trailing-edge value—a classic sanity check for viscous drag.',
    codeModule: 'src/lib/aeroPhysics.ts → computeFlatPlateSkinFriction',
    sourceLabel: 'NASA NTRS Record (19930093700)',
    sourceUrl: 'https://ntrs.nasa.gov/citations/19930093700',
  },
  {
    id: 'qian-d2q9-lbm-1992',
    topic: 'boundary-cfd',
    topicLabel: 'Boundary Layers & LBM CFD',
    title: 'Lattice BGK Models for Navier-Stokes Equation (D2Q9)',
    authors: 'Yue Hong Qian, Dominique d’Humières & Pierre Lallemand',
    year: '1992',
    publication: 'Europhysics Letters (EPL), Vol. 17, No. 6, pp. 479–484',
    equation: 'f_i(x + c_iΔt, t + Δt) − f_i(x, t) = −(1/τ)[f_i(x, t) − f_i^eq(ρ, u)]',
    howUsedInAeroMatrix:
      'Forms the discrete 9-velocity lattice Boltzmann BGK collision-streaming scheme running on a 640 × 320 grid in AeroMatrix’s 2D Airfoil Lab to resolve unsteady vortex shedding and wake dynamics.',
    keyTakeaway:
      'Recovering the incompressible Navier–Stokes equations from local collision and nearest-neighbor streaming makes real-time interactive 2D CFD feasible directly inside the browser.',
    codeModule: 'src/lib/lbm/ → D2Q9 LBM Solver',
    sourceLabel: 'DOI: 10.1209/0295-5075/17/6/001',
    sourceUrl: 'https://doi.org/10.1209/0295-5075/17/6/001',
  },
];
