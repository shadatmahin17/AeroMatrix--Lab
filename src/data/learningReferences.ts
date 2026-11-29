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
  application: string;
  keyTakeaway: string;
  sourceLabel: string;
  sourceUrl: string;
}

export const REFERENCE_ARTICLES: ReferenceArticle[] = [
  {
    id: 'us-std-atm-1976',
    topic: 'atmosphere',
    topicLabel: 'Atmosphere & Compressibility',
    title: 'U.S. Standard Atmosphere, 1976 (NASA-TM-X-74335)',
    authors: 'NOAA, NASA & U.S. Air Force',
    year: '1976',
    publication: 'U.S. Government Printing Office · ICAO Doc 7488 Alignment',
    equation: 'P = P₀ (T / T₀)^(g₀ / (R·L))   [h ≤ 11 km]  ·  P = P₁₁ exp(−g₀(h − 11 km) / (R·T₁₁))   [11–20 km]',
    application:
      'Models temperature lapse across the 0–11 km troposphere and constant temperature in the 11–20 km lower stratosphere to determine density ρ, pressure P, and speed of sound a = √(γRT).',
    keyTakeaway:
      'Because density drops exponentially while temperature flattens above 11 km, dynamic pressure and Reynolds number decline steeply with climb even at fixed airspeed.',
    sourceLabel: 'NASA NTRS (19770009539)',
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
    application:
      'Couples dynamic air viscosity μ to local static temperature T so chord Reynolds number Re = ρVc/μ and continuum Knudsen checks respond accurately to altitude changes.',
    keyTakeaway:
      'Gas viscosity drops modestly in cold high-altitude air (~20% from sea level to 11 km), so the ~70% drop in air density dominates the altitude drop in Reynolds number.',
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
    application:
      'Applies subsonic compressibility scaling to incompressible surface pressures and thin-airfoil lift-curve slopes across moderate-to-high subsonic flight speeds.',
    keyTakeaway:
      'Above Mach 0.30, compressibility intensifies upper-surface suction peaks by factor β⁻¹ = (1 − M²)⁻¹/² until transonic shock waves appear near Mach 0.70.',
    sourceLabel: 'DOI: 10.1098/rspa.1928.0039',
    sourceUrl: 'https://doi.org/10.1098/rspa.1928.0039',
  },
  {
    id: 'abbott-vondoenhoff-naca824',
    topic: 'cp-stall',
    topicLabel: 'Airfoils & Stall Physics',
    title: 'Summary of Airfoil Data (NACA Report No. 824)',
    authors: 'Ira H. Abbott, Albert E. von Doenhoff & Louis S. Stivers Jr.',
    year: '1945',
    publication: 'National Advisory Committee for Aeronautics (NACA) Technical Report 824',
    equation: 'y_t = 5t (0.2969√x − 0.1260x − 0.3516x² + 0.2843x³ − 0.1015x⁴)',
    application:
      'Defines the classical NACA 4-digit thickness and camber distributions alongside wind-tunnel reference polars (Cl_max, Cd_min, α_0L, and stall angle) at Re = 3.0×10⁶.',
    keyTakeaway:
      'Adding 2% camber (NACA 2412 vs. NACA 0012) shifts zero-lift angle negative (α_0L ≈ −2.1°) and raises maximum lift while keeping attached-flow drag low.',
    sourceLabel: 'NASA NTRS (19930090976)',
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
    equation: 'Cp(x/c) = 1 − (V_e / V∞)²   ·   Coupled Linear-Vorticity Panel + e^N Transition',
    application:
      'Provides the digitized chordwise pressure stations (N_crit = 9) plotted alongside the interactive pressure curves to verify leading-edge suction peaks and trailing-edge Kutta closure.',
    keyTakeaway:
      'Comparing integrated Cp across upper and lower surfaces reveals how much lift comes from upper suction versus lower compression and confirms smooth pressure recovery at the trailing edge.',
    sourceLabel: 'MIT XFOIL Portal',
    sourceUrl: 'https://web.mit.edu/drela/Public/web/xfoil/',
  },
  {
    id: 'kirchhoff-thwaites-stall',
    topic: 'cp-stall',
    topicLabel: 'Airfoils & Stall Physics',
    title: 'Approximate Calculation of the Laminar Boundary Layer & Kirchhoff Separation',
    authors: 'Bryan Thwaites (1949) · Gustav Kirchhoff (1869)',
    year: '1949',
    publication: 'The Aeronautical Quarterly, Vol. 1, pp. 245–280',
    equation: 'K_sep = ((1 + √(x_sep / c)) / 2)²   ·   CL = CL,lin · K_sep',
    application:
      'Tracks how trailing-edge flow separation marches forward as angle of attack approaches stall, smoothly rolling off linear attached lift rather than dropping abruptly.',
    keyTakeaway:
      'On cambered sections like NACA 2412, boundary-layer separation begins near the trailing edge and advances upstream, producing a progressive, predictable stall.',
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
    publication: 'NACA Technical Report No. 116 (Göttingen Lectures)',
    equation: 'α_i = CL / (π·e·AR)  ·  ε = 2α_i  ·  CDi = CL² / (π·e·AR)  ·  Γ₀ = (2/π)·V∞·c̄·CL',
    application:
      'Transforms 2D airfoil section data into 3D finite-wing lift slopes, induced drag CDi, Trefftz far-wake downwash angles ε, and elliptic spanwise circulation Γ(y).',
    keyTakeaway:
      'Wingtip vortices induce downward velocity across the span, tilting the lift vector aft to create induced drag—doubling Aspect Ratio AR cuts induced drag in half at fixed CL.',
    sourceLabel: 'NASA NTRS (19930091178)',
    sourceUrl: 'https://ntrs.nasa.gov/citations/19930091178',
  },
  {
    id: 'helmbold-raymer-slope',
    topic: 'lifting-line',
    topicLabel: 'Finite Wing & Vortices',
    title: 'Low-Aspect-Ratio & Swept Finite-Wing Lift Curve Slope',
    authors: 'H. B. Helmbold (1942) · Daniel P. Raymer (2018)',
    year: '1942',
    publication: 'Jahrbuch der Deutschen Luftfahrtforschung / AIAA Education Series',
    equation: 'CLα = (2π·AR) / (2 + √(4 + (AR·β/η)² · (1 + tan²Λ / β²)))',
    application:
      'Predicts compressible, swept finite-wing lift slopes for both high-aspect-ratio airliners and low-aspect-ratio delta or fighter planforms.',
    keyTakeaway:
      'Classical Prandtl lifting-line overestimates lift slope on stubby or swept wings; the Helmbold–Raymer relation accounts for three-dimensional tip and sweep coupling.',
    sourceLabel: 'NASA NTRS Search',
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
    application:
      'Regularizes horseshoe vortex filaments in 3D wind-tunnel flow visualization so velocity smoothly transitions to solid-body rotation inside the viscous vortex core.',
    keyTakeaway:
      'Viscous core smoothing eliminates unphysical infinite speeds near vortex filaments while accurately capturing wingtip roll-up and trailing downwash.',
    sourceLabel: 'DOI: 10.1007/BF00198434',
    sourceUrl: 'https://doi.org/10.1007/BF00198434',
  },
  {
    id: 'blasius-schlichting-cf',
    topic: 'boundary-cfd',
    topicLabel: 'Boundary Layers & Flow Solvers',
    title: 'Boundary-Layer Theory: Blasius Similarity & Prandtl–Schlichting Laws',
    authors: 'Heinrich Blasius (1908) · Hermann Schlichting',
    year: '1908',
    publication: 'Zeitschrift für Mathematik und Physik / NACA TM-1256',
    equation: 'Cf,lam(x) = 0.664/√Re_x (Mean 1.328/√Re)  ·  Cf,turb(x) = 0.0592/Re_x^0.2 (Mean 0.074/Re^0.2)',
    application:
      'Evaluates local and plate-averaged skin-friction drag for laminar and turbulent boundary layers across Reynolds numbers from 10⁴ to 10⁸.',
    keyTakeaway:
      'Integrating x⁻¹/² laminar shear stress from leading to trailing edge yields an average friction coefficient exactly double the trailing-edge local value.',
    sourceLabel: 'NASA NTRS (19930093700)',
    sourceUrl: 'https://ntrs.nasa.gov/citations/19930093700',
  },
  {
    id: 'qian-d2q9-lbm-1992',
    topic: 'boundary-cfd',
    topicLabel: 'Boundary Layers & Flow Solvers',
    title: 'Lattice BGK Models for Navier-Stokes Equation (D2Q9)',
    authors: 'Yue Hong Qian, Dominique d’Humières & Pierre Lallemand',
    year: '1992',
    publication: 'Europhysics Letters (EPL), Vol. 17, No. 6, pp. 479–484',
    equation: 'f_i(x + c_iΔt, t + Δt) − f_i(x, t) = −(1/τ)[f_i(x, t) − f_i^eq(ρ, u)]',
    application:
      'Drives the interactive 2D wind-tunnel flow solver using nine discrete lattice velocities on a uniform grid to capture unsteady vortex shedding and wake dynamics.',
    keyTakeaway:
      'Local particle collision paired with nearest-neighbor streaming recovers the incompressible Navier–Stokes equations at interactive frame rates.',
    sourceLabel: 'DOI: 10.1209/0295-5075/17/6/001',
    sourceUrl: 'https://doi.org/10.1209/0295-5075/17/6/001',
  },
];
