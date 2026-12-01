import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import * as d3 from 'd3';
import {
  ArrowLeft,
  ArrowSquareOut,
  ArrowUpRight,
  BookOpenText,
  CheckCircle,
  CompassRose,
  Gauge,
  GraduationCap,
  Play,
  WarningCircle,
  Wind,
  XCircle,
} from '@phosphor-icons/react';
import {
  computeChordwiseCpAndLift,
  computeDimensionlessAndGuardrails,
  computeFiniteWingAerodynamics,
  computeFlatPlateSkinFriction,
  computeISA,
  computeSeparationOnset,
  ISA_CONSTANTS,
} from '../lib/aeroPhysics';
import {
  AIRCRAFT_MODELS,
  computeBenchmarkMatchConditions,
} from '../utils/airfoilGenerators';
import {
  convert2DBenchmarkToFiniteWing,
  getBenchmarkCpStations,
  NACA_BENCHMARKS,
} from '../data/nacaBenchmarks';
import {
  REFERENCE_ARTICLES,
  type ReferenceTopicId,
} from '../data/learningReferences';
import { AircraftModelType } from '../types/aerodynamics';

type LearningModuleId = 'atmosphere' | 'cp-stall' | 'lifting-line' | 'boundary-quiz';

interface LearningLabPageProps {
  onApplyToWorkstation?: (preset: {
    modelType: AircraftModelType;
    aoaDeg: number;
    airspeedKts: number;
    altitudeFt: number;
    flapsDeg: number;
  }) => void;
}

interface QuizQuestion {
  id: string;
  topic: string;
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

const QUIZ_QUESTIONS: QuizQuestion[] = [
  {
    id: 'q1-isa',
    topic: 'Atmosphere & Viscosity',
    prompt:
      'Climbing from sea level (0 m) to the tropopause (11,000 m) at fixed true airspeed V∞ and chord c, what happens to Reynolds number Re = ρ·V∞·c / μ?',
    options: [
      'Re drops sharply because air density ρ falls ~70% while viscosity μ drops only ~20%',
      'Re stays constant because temperature and pressure cancel out in Sutherland’s law',
      'Re increases because the speed of sound is lower in cold upper air',
      'Re doubles because the lower stratosphere becomes isothermal above 11 km',
    ],
    correctIndex: 0,
    explanation:
      'At 11,000 m, standard air density falls from 1.225 to 0.364 kg/m³ (0.297× sea level), while Sutherland dynamic viscosity only drops from 1.789×10⁻⁵ to 1.422×10⁻⁵ Pa·s (0.795×). As a result, Re drops to roughly 37% of its sea-level value.',
  },
  {
    id: 'q2-pg',
    topic: 'Prandtl–Glauert Correction',
    prompt:
      'An airfoil at M∞ = 0.60 has an incompressible suction peak Cp,0 = −1.60. What does the Prandtl–Glauert correction Cp,corr = Cp,0 / √(1 − M∞²) predict?',
    options: [
      'Cp,corr = −1.28 (suction weakens as air compresses)',
      'Cp,corr = −2.00 (suction intensifies by factor 1 / 0.80 = 1.25)',
      'Cp,corr = −1.60 (no compressibility effect below Mach 0.70)',
      'Cp,corr = −4.44 (supersonic Ackeret wave scaling applies)',
    ],
    correctIndex: 1,
    explanation:
      'At M∞ = 0.60, β = √(1 − 0.60²) = √0.64 = 0.80, giving β⁻¹ = 1.25. Multiplying −1.60 × 1.25 yields Cp,corr = −2.00. Above M = 0.30, incompressible Bernoulli underestimates pressure magnitudes.',
  },
  {
    id: 'q3-lifting-line',
    topic: 'Prandtl Lifting-Line',
    prompt:
      'A finite wing with Aspect Ratio AR = 8 and Oswald efficiency e = 0.80 produces CL = 0.80. What are its induced angle αi and far-wake downwash ε = 2αi?',
    options: [
      'αi ≈ 0.0398 rad (2.28°), ε ≈ 4.56°, CDi ≈ 0.0318',
      'αi ≈ 0.0199 rad (1.14°), ε ≈ 1.14°, CDi ≈ 0.0159',
      'αi ≈ 0.0796 rad (4.56°), ε ≈ 2.28°, CDi ≈ 0.0637',
      'αi = 0° because downwash only forms behind cambered wings',
    ],
    correctIndex: 0,
    explanation:
      'αi = CL / (π·e·AR) = 0.80 / (π × 0.80 × 8) = 1 / (8π) ≈ 0.03979 rad (2.28°). Far downstream in the wake, downwash doubles to ε = 2αi ≈ 4.56°, and induced drag is CDi = CL² / (π·e·AR) ≈ 0.0318.',
  },
  {
    id: 'q4-cf',
    topic: 'Flat-Plate Skin Friction',
    prompt:
      'How does the plate-averaged laminar Blasius skin-friction coefficient Cf̄ compare to the trailing-edge local value Cf(x = c) at the same Reynolds number Re?',
    options: [
      'They are identical: Cf̄ = Cf(c) = 0.664 / √Re',
      'Plate-averaged Cf̄ is exactly twice the trailing-edge value: Cf̄ = 1.328 / √Re',
      'Trailing-edge Cf(c) is larger because the boundary layer thickens downstream',
      'Both follow Re⁻⁰·² scaling just like turbulent Schlichting flow',
    ],
    correctIndex: 1,
    explanation:
      'Integrating local shear Cf,x = 0.664 / √Re_x from x/c = 0 to 1 evaluates ∫₀¹ x⁻¹/² dx = 2, so the plate-averaged Blasius friction coefficient is Cf̄ = 2 × 0.664 / √Re = 1.328 / √Re.',
  },
  {
    id: 'q5-kutta',
    topic: 'Circulation & Lift',
    prompt:
      'Why does substituting Γ_eq = ½·V∞·c·CL into L = ρ·V∞·Γ_eq·b NOT prove a wing lift calculation is physically accurate?',
    options: [
      'Because Kutta–Joukowski only applies to supersonic delta wings',
      'Because substituting Γ_eq = ½·V∞·c·CL into ρ·V∞·Γ_eq·b reduces identically back to ½·ρ·V∞²·S·CL',
      'Because dynamic pressure depends on viscosity μ instead of air density ρ',
      'Because Γ_eq already contains induced drag CDi',
    ],
    correctIndex: 1,
    explanation:
      'With wing area S = b·c and dynamic pressure q∞ = ½·ρ·V∞², L = ρ·V∞·(½·V∞·c·CL)·b simplifies back to q∞·S·CL algebraically. Real aerodynamic validation requires comparing pressure and force against geometry and wind-tunnel data.',
  },
];

const MODULE_META: Array<{
  id: LearningModuleId;
  num: string;
  navLabel: string;
  tabLabel: string;
  refTopic: ReferenceTopicId;
}> = [
  {
    id: 'atmosphere',
    num: '01.',
    navLabel: 'Atmosphere',
    tabLabel: 'Atmosphere & Mach',
    refTopic: 'atmosphere',
  },
  {
    id: 'cp-stall',
    num: '02.',
    navLabel: 'Airfoils',
    tabLabel: 'Airfoil Pressure & Stall',
    refTopic: 'cp-stall',
  },
  {
    id: 'lifting-line',
    num: '03.',
    navLabel: 'Finite Wings',
    tabLabel: 'Finite Wings',
    refTopic: 'lifting-line',
  },
  {
    id: 'boundary-quiz',
    num: '04.',
    navLabel: 'Boundary Layer',
    tabLabel: 'Boundary Layer & Quiz',
    refTopic: 'boundary-cfd',
  },
];

const D3_MONO_FONT = '"JetBrains Mono", ui-monospace, monospace';

interface D3LineSeries {
  name: string;
  color: string;
  data: Array<[number, number]>;
  yAxisIndex?: 0 | 1;
  width?: number;
  dashed?: 'dashed' | 'dotted';
  smooth?: boolean;
  showDots?: 'circle' | 'diamond';
}

interface D3ScatterMarker {
  name: string;
  color: string;
  x: number;
  y: number;
  yAxisIndex?: 0 | 1;
  radius?: number;
}

interface D3LearningChartSpec {
  heightPx: number;
  xDomain: [number, number];
  xLabel: string;
  xTicks?: number;
  xFormat?: (v: number) => string;
  yDomain: [number, number];
  yLabel: string;
  yLabelColor?: string;
  yInvert?: boolean;
  y2Domain?: [number, number];
  y2Label?: string;
  y2LabelColor?: string;
  verticalRefLine?: { x: number; label: string };
  series: D3LineSeries[];
  markers?: D3ScatterMarker[];
  formatProbe: (xVal: number) => string;
}

function D3LearningChart({ spec, ariaLabel }: { spec: D3LearningChartSpec; ariaLabel: string }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const probeStateRef = useRef<{
    x: d3.ScaleLinear<number, number>;
    innerW: number;
    formatProbe: (v: number) => string;
  } | null>(null);
  const [width, setWidth] = useState(640);
  const [probe, setProbe] = useState<string | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const sync = () => {
      const w = Math.max(260, Math.floor(el.clientWidth));
      setWidth((prev) => (prev === w ? prev : w));
    };
    sync();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(sync) : null;
    ro?.observe(el);
    return () => ro?.disconnect();
  }, []);

  useEffect(() => {
    setProbe(null);
  }, [ariaLabel]);

  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl) return;

    const svg = d3.select(svgEl);
    const height = spec.heightPx;
    const hasY2 = Boolean(spec.y2Domain);
    const compact = width < 420;
    const margin = {
      top: 24,
      right: hasY2 ? (compact ? 42 : 52) : 16,
      bottom: 36,
      left: compact ? 42 : 52,
    };
    const innerW = Math.max(120, width - margin.left - margin.right);
    const innerH = Math.max(80, height - margin.top - margin.bottom);
    const clipId = `learn-clip-${ariaLabel.replace(/\W+/g, '-').toLowerCase()}`;

    svg
      .attr('viewBox', `0 0 ${width} ${height}`)
      .attr('width', width)
      .attr('height', height);

    // Initialize persistent SVG skeleton once
    if (svg.select('g.chart-root').empty()) {
      svg.selectAll('*').remove();
      svg.append('rect').attr('class', 'chart-bg').attr('x', 0).attr('y', 0).attr('fill', '#FFFFFF');
      const defs = svg.append('defs');
      defs.append('clipPath').attr('id', clipId).append('rect').attr('class', 'clip-rect');

      const root = svg.append('g').attr('class', 'chart-root');
      root.append('g').attr('class', 'grid-y');
      root.append('g').attr('class', 'grid-x');
      root.append('g').attr('class', 'zero-lines');
      root.append('g').attr('class', 'ref-line-group');
      root.append('g').attr('class', 'plot-area').attr('clip-path', `url(#${clipId})`);
      root.append('g').attr('class', 'marker-area').attr('clip-path', `url(#${clipId})`);
      root.append('g').attr('class', 'x-axis');
      root.append('text').attr('class', 'x-label').attr('text-anchor', 'middle');
      root.append('g').attr('class', 'y-axis');
      root.append('text').attr('class', 'y-label');
      root.append('g').attr('class', 'y2-axis');
      root.append('text').attr('class', 'y2-label');
      root
        .append('line')
        .attr('class', 'focus-line')
        .attr('y1', 0)
        .attr('stroke', '#1769AA')
        .attr('stroke-width', 1)
        .attr('stroke-dasharray', '3 2')
        .attr('opacity', 0.55)
        .style('display', 'none')
        .attr('pointer-events', 'none');

      const overlay = root
        .append('rect')
        .attr('class', 'probe-overlay')
        .attr('fill', 'transparent')
        .style('cursor', 'crosshair')
        .style('touch-action', 'pan-y');

      const updateProbeAtEvent = (event: PointerEvent | MouseEvent) => {
        const state = probeStateRef.current;
        const node = overlay.node();
        if (!state || !node) return;
        const [mx] = d3.pointer(event, node);
        const clampedX = Math.max(0, Math.min(state.innerW, mx));
        const xVal = state.x.invert(clampedX);
        root.select('.focus-line').style('display', null).attr('x1', clampedX).attr('x2', clampedX);
        setProbe(state.formatProbe(xVal));
      };

      overlay
        .on('pointerleave mouseleave', () => {
          root.select('.focus-line').style('display', 'none');
          setProbe(null);
        })
        .on('pointerdown pointermove mousemove', (event) => {
          updateProbeAtEvent(event);
        });
    }

    svg.select('rect.chart-bg').attr('width', width).attr('height', height);
    svg.select('defs clipPath').attr('id', clipId);
    svg.select('defs clipPath rect.clip-rect').attr('width', innerW).attr('height', innerH);

    const g = svg.select<SVGGElement>('g.chart-root').attr('transform', `translate(${margin.left},${margin.top})`);
    g.select('g.plot-area').attr('clip-path', `url(#${clipId})`);
    g.select('g.marker-area').attr('clip-path', `url(#${clipId})`);
    g.select('line.focus-line').attr('y2', innerH);
    g.select('rect.probe-overlay').attr('width', innerW).attr('height', innerH);

    const x = d3.scaleLinear().domain(spec.xDomain).range([0, innerW]);
    const y0 = d3
      .scaleLinear()
      .domain(spec.yDomain)
      .range(spec.yInvert ? [0, innerH] : [innerH, 0]);
    const y1 = spec.y2Domain ? d3.scaleLinear().domain(spec.y2Domain).range([innerH, 0]) : null;

    probeStateRef.current = { x, innerW, formatProbe: spec.formatProbe };

    g.select<SVGGElement>('g.grid-y')
      .call(d3.axisLeft(y0).ticks(5).tickSize(-innerW).tickFormat(() => ''))
      .call((sel) => sel.select('.domain').remove())
      .call((sel) =>
        sel.selectAll('line').attr('stroke', '#E2E8F0').attr('stroke-dasharray', '3 3')
      );

    g.select<SVGGElement>('g.grid-x')
      .attr('transform', `translate(0,${innerH})`)
      .call(
        d3
          .axisBottom(x)
          .ticks(compact ? 4 : (spec.xTicks ?? 5))
          .tickSize(-innerH)
          .tickFormat(() => '')
      )
      .call((sel) => sel.select('.domain').remove())
      .call((sel) =>
        sel.selectAll('line').attr('stroke', '#E2E8F0').attr('stroke-dasharray', '3 3')
      );

    const zeroLinesData: Array<{ x1: number; x2: number; y1: number; y2: number }> = [];
    if (spec.yDomain[0] <= 0 && spec.yDomain[1] >= 0) {
      zeroLinesData.push({ x1: 0, x2: innerW, y1: y0(0), y2: y0(0) });
    }
    if (spec.xDomain[0] <= 0 && spec.xDomain[1] >= 0) {
      zeroLinesData.push({ x1: x(0), x2: x(0), y1: 0, y2: innerH });
    }
    g.select('g.zero-lines')
      .selectAll<SVGLineElement, (typeof zeroLinesData)[number]>('line')
      .data(zeroLinesData)
      .join('line')
      .attr('x1', (d) => d.x1)
      .attr('x2', (d) => d.x2)
      .attr('y1', (d) => d.y1)
      .attr('y2', (d) => d.y2)
      .attr('stroke', '#CBD5E1')
      .attr('stroke-width', 1);

    const refData = spec.verticalRefLine ? [spec.verticalRefLine] : [];
    g.select('g.ref-line-group')
      .selectAll<SVGLineElement, NonNullable<D3LearningChartSpec['verticalRefLine']>>('line')
      .data(refData)
      .join('line')
      .attr('x1', (d) => x(d.x))
      .attr('x2', (d) => x(d.x))
      .attr('y1', 0)
      .attr('y2', innerH)
      .attr('stroke', '#64748B')
      .attr('stroke-width', 1.2)
      .attr('stroke-dasharray', '4 3');

    g.select('g.ref-line-group')
      .selectAll<SVGTextElement, NonNullable<D3LearningChartSpec['verticalRefLine']>>('text')
      .data(refData)
      .join('text')
      .attr('x', (d) => Math.min(innerW - 86, x(d.x) + 6))
      .attr('y', 12)
      .style('font-family', D3_MONO_FONT)
      .style('font-size', compact ? '8.5px' : '9.5px')
      .attr('fill', '#475569')
      .text((d) => d.label);

    const plotArea = g.select<SVGGElement>('g.plot-area');
    const diamondGen = d3.symbol().type(d3.symbolDiamond).size(26);

    plotArea
      .selectAll<SVGPathElement, D3LineSeries>('path.series-line')
      .data(spec.series, (d) => d.name)
      .join('path')
      .attr('class', 'series-line')
      .attr('fill', 'none')
      .attr('stroke', (s) => s.color)
      .attr('stroke-width', (s) => s.width ?? 2.2)
      .attr('stroke-dasharray', (s) =>
        s.dashed === 'dashed' ? '5 3' : s.dashed === 'dotted' ? '2 3' : 'none'
      )
      .attr('d', (s) => {
        const yScale = s.yAxisIndex === 1 && y1 ? y1 : y0;
        const lineGen = d3
          .line<[number, number]>()
          .x((d) => x(d[0]))
          .y((d) => yScale(d[1]));
        if (s.smooth) lineGen.curve(d3.curveMonotoneX);
        return lineGen(s.data) ?? '';
      });

    const circleDots: Array<{ x: number; y: number; color: string; yAxisIndex?: 0 | 1 }> = [];
    const diamondDots: Array<{ x: number; y: number; color: string; yAxisIndex?: 0 | 1 }> = [];
    for (const s of spec.series) {
      if (s.showDots === 'circle') {
        for (const pt of s.data) {
          circleDots.push({ x: pt[0], y: pt[1], color: s.color, yAxisIndex: s.yAxisIndex });
        }
      } else if (s.showDots === 'diamond') {
        for (const pt of s.data) {
          diamondDots.push({ x: pt[0], y: pt[1], color: s.color, yAxisIndex: s.yAxisIndex });
        }
      }
    }

    plotArea
      .selectAll<SVGCircleElement, (typeof circleDots)[number]>('circle.series-dot')
      .data(circleDots)
      .join('circle')
      .attr('class', 'series-dot')
      .attr('cx', (d) => x(d.x))
      .attr('cy', (d) => (d.yAxisIndex === 1 && y1 ? y1 : y0)(d.y))
      .attr('r', 2.8)
      .attr('fill', (d) => d.color);

    plotArea
      .selectAll<SVGPathElement, (typeof diamondDots)[number]>('path.series-diamond')
      .data(diamondDots)
      .join('path')
      .attr('class', 'series-diamond')
      .attr('d', diamondGen)
      .attr('transform', (d) => `translate(${x(d.x)},${(d.yAxisIndex === 1 && y1 ? y1 : y0)(d.y)})`)
      .attr('fill', (d) => d.color);

    const markers = spec.markers ?? [];
    const markerArea = g.select<SVGGElement>('g.marker-area');
    markerArea
      .selectAll<SVGCircleElement, D3ScatterMarker>('circle.marker-halo')
      .data(markers, (m) => m.name)
      .join('circle')
      .attr('class', 'marker-halo')
      .attr('cx', (m) => x(m.x))
      .attr('cy', (m) => (m.yAxisIndex === 1 && y1 ? y1 : y0)(m.y))
      .attr('r', (m) => (m.radius ?? 5) + 4)
      .attr('fill', (m) => m.color)
      .attr('opacity', 0.16);

    markerArea
      .selectAll<SVGCircleElement, D3ScatterMarker>('circle.marker-dot')
      .data(markers, (m) => m.name)
      .join('circle')
      .attr('class', 'marker-dot')
      .attr('cx', (m) => x(m.x))
      .attr('cy', (m) => (m.yAxisIndex === 1 && y1 ? y1 : y0)(m.y))
      .attr('r', (m) => m.radius ?? 5)
      .attr('fill', (m) => m.color)
      .attr('stroke', '#FFFFFF')
      .attr('stroke-width', 2);

    const xAxis = d3.axisBottom(x).ticks(compact ? 4 : (spec.xTicks ?? 5));
    if (spec.xFormat) {
      xAxis.tickFormat((v) => spec.xFormat!(Number(v)));
    }
    g.select<SVGGElement>('g.x-axis')
      .attr('transform', `translate(0,${innerH})`)
      .call(xAxis)
      .call((sel) => sel.select('.domain').attr('stroke', '#CBD5E1'))
      .call((sel) => sel.selectAll('line').attr('stroke', '#CBD5E1'))
      .call((sel) =>
        sel
          .selectAll('text')
          .style('font-family', D3_MONO_FONT)
          .style('font-size', compact ? '9px' : '10px')
          .attr('fill', '#5C6670')
      );

    g.select('text.x-label')
      .attr('x', innerW / 2)
      .attr('y', innerH + 29)
      .style('font-family', D3_MONO_FONT)
      .style('font-size', compact ? '9.5px' : '10.5px')
      .attr('fill', '#5C6670')
      .text(spec.xLabel);

    g.select<SVGGElement>('g.y-axis')
      .call(d3.axisLeft(y0).ticks(5))
      .call((sel) => sel.select('.domain').attr('stroke', '#CBD5E1'))
      .call((sel) => sel.selectAll('line').attr('stroke', '#CBD5E1'))
      .call((sel) =>
        sel
          .selectAll('text')
          .style('font-family', D3_MONO_FONT)
          .style('font-size', compact ? '9px' : '10px')
          .attr('fill', '#5C6670')
      );

    g.select('text.y-label')
      .attr('x', -margin.left + 6)
      .attr('y', -9)
      .style('font-family', D3_MONO_FONT)
      .style('font-size', compact ? '9px' : '10px')
      .attr('fill', spec.yLabelColor ?? '#5C6670')
      .text(spec.yLabel);

    if (y1 && spec.y2Label) {
      g.select<SVGGElement>('g.y2-axis')
        .style('display', null)
        .attr('transform', `translate(${innerW},0)`)
        .call(d3.axisRight(y1).ticks(5))
        .call((sel) => sel.select('.domain').attr('stroke', '#CBD5E1'))
        .call((sel) => sel.selectAll('line').attr('stroke', '#CBD5E1'))
        .call((sel) =>
          sel
            .selectAll('text')
            .style('font-family', D3_MONO_FONT)
            .style('font-size', compact ? '9px' : '10px')
            .attr('fill', spec.y2LabelColor ?? '#D97706')
        );

      g.select('text.y2-label')
        .style('display', null)
        .attr('x', innerW + 4)
        .attr('y', -9)
        .style('font-family', D3_MONO_FONT)
        .style('font-size', compact ? '9px' : '10px')
        .attr('fill', spec.y2LabelColor ?? '#D97706')
        .text(spec.y2Label);
    } else {
      g.select('g.y2-axis').style('display', 'none');
      g.select('text.y2-label').style('display', 'none');
    }
  }, [width, spec, ariaLabel]);

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[11px] font-mono text-[#5C6670]">
        {spec.series.map((s) => (
          <span key={s.name} className="inline-flex items-center gap-2">
            <svg width="18" height="8" aria-hidden="true" className="shrink-0">
              <line
                x1="0"
                y1="4"
                x2="18"
                y2="4"
                stroke={s.color}
                strokeWidth={s.width ?? 2.2}
                strokeDasharray={
                  s.dashed === 'dashed' ? '4 2.5' : s.dashed === 'dotted' ? '2 2.5' : undefined
                }
              />
            </svg>
            <span>{s.name}</span>
          </span>
        ))}
      </div>

      <div ref={containerRef} className="w-full" style={{ height: spec.heightPx }}>
        <svg ref={svgRef} className="w-full h-full block select-none" role="img" aria-label={ariaLabel} />
      </div>

      <div className="min-h-[22px] text-[11px] font-mono tabular-nums text-[#5C6670] flex items-center justify-between border-t border-[var(--border)] pt-2">
        <span className={probe ? 'text-[#161A1D] font-medium break-words' : ''}>
          {probe ?? 'Hover or drag across the plot to inspect exact coordinates'}
        </span>
      </div>
    </div>
  );
}

export default function LearningLabPage({ onApplyToWorkstation }: LearningLabPageProps) {
  const navigate = useNavigate();
  const workbenchRef = useRef<HTMLDivElement>(null);
  const referencesSectionRef = useRef<HTMLElement>(null);
  const [activeModule, setActiveModule] = useState<LearningModuleId>('atmosphere');
  const [refFilter, setRefFilter] = useState<'all' | ReferenceTopicId>('all');

  // Module 1: ISA & Compressibility State
  const [altitudeM, setAltitudeM] = useState<number>(5000);
  const [velocityMs, setVelocityMs] = useState<number>(180);
  const [chordM, setChordM] = useState<number>(1.5);

  const isaState = useMemo(() => computeISA(altitudeM), [altitudeM]);
  const dimState = useMemo(
    () =>
      computeDimensionlessAndGuardrails({
        density_kg_m3: isaState.density_kg_m3,
        dynamicViscosity_Pa_s: isaState.dynamicViscosity_Pa_s,
        speedOfSound_ms: isaState.speedOfSound_ms,
        velocity_ms: velocityMs,
        chord_m: chordM,
      }),
    [isaState, velocityMs, chordM]
  );

  const isaProfileData = useMemo(() => {
    const sea = computeISA(0);
    const pts: Array<{ hKm: number; tempK: number; densityRatio: number; pressureRatio: number }> = [];
    for (let h = 0; h <= 20000; h += 500) {
      const s = computeISA(h);
      pts.push({
        hKm: h / 1000,
        tempK: Number(s.temperature_K.toFixed(2)),
        densityRatio: Number((s.density_kg_m3 / sea.density_kg_m3).toFixed(4)),
        pressureRatio: Number((s.pressure_Pa / sea.pressure_Pa).toFixed(4)),
      });
    }
    return pts;
  }, []);

  const isaChartSpec = useMemo<D3LearningChartSpec>(() => {
    const altKm = altitudeM / 1000;
    const sea = computeISA(0);
    const curRhoRatio = Number((isaState.density_kg_m3 / sea.density_kg_m3).toFixed(4));
    const bisect = d3.bisector<(typeof isaProfileData)[number], number>((d) => d.hKm).center;

    return {
      heightPx: 295,
      xDomain: [0, 20],
      xLabel: 'Altitude (km)',
      yDomain: [0, 1.05],
      yLabel: 'ρ/ρ₀, P/P₀',
      yLabelColor: '#1769AA',
      y2Domain: [200, 300],
      y2Label: 'T (K)',
      y2LabelColor: '#D97706',
      verticalRefLine: { x: 11, label: 'Tropopause 11 km' },
      series: [
        {
          name: 'Density ρ/ρ₀',
          color: '#1769AA',
          width: 2.5,
          smooth: true,
          data: isaProfileData.map((p) => [p.hKm, p.densityRatio]),
        },
        {
          name: 'Pressure P/P₀',
          color: '#059669',
          width: 2,
          dashed: 'dashed',
          smooth: true,
          data: isaProfileData.map((p) => [p.hKm, p.pressureRatio]),
        },
        {
          name: 'Temperature T (K)',
          color: '#D97706',
          width: 2.2,
          yAxisIndex: 1,
          data: isaProfileData.map((p) => [p.hKm, p.tempK]),
        },
      ],
      markers: [
        {
          name: 'Selected Altitude',
          color: '#1769AA',
          x: altKm,
          y: curRhoRatio,
          radius: 5.5,
        },
      ],
      formatProbe: (hKmVal) => {
        const idx = Math.max(0, Math.min(isaProfileData.length - 1, bisect(isaProfileData, hKmVal)));
        const pt = isaProfileData[idx];
        return `h = ${pt.hKm.toFixed(1)} km · ρ/ρ₀ = ${pt.densityRatio.toFixed(4)} · P/P₀ = ${pt.pressureRatio.toFixed(4)} · T = ${pt.tempK.toFixed(1)} K`;
      },
    };
  }, [altitudeM, isaState.density_kg_m3, isaProfileData]);

  // Module 2: Airfoil Cp(x/c), Kutta Closure & Stall Progression
  const [foilId, setFoilId] = useState<'naca0012' | 'naca2412'>('naca2412');
  const [foilAoaDeg, setFoilAoaDeg] = useState<number>(6.0);
  const [foilMach, setFoilMach] = useState<number>(0.15);
  const [foilReynolds, setFoilReynolds] = useState<number>(3_000_000);

  const foilEval = useMemo(() => {
    const cfg = AIRCRAFT_MODELS[foilId];
    const dataset = NACA_BENCHMARKS[foilId];
    const reynoldsShift = Math.max(-1.8, Math.min(1.8, Math.log10(Math.max(1e4, foilReynolds) / 3e6) * 0.85));
    const effStall = Math.max(4, cfg.stallAngle + reynoldsShift);
    const sep = computeSeparationOnset({
      aoaDeg: foilAoaDeg,
      posStallAngle: cfg.stallAngle,
      negStallAngle: foilId === 'naca0012' ? cfg.stallAngle : cfg.stallAngle * 0.8,
      reynolds: foilReynolds,
    });

    const isStalled = Math.abs(foilAoaDeg) >= effStall;
    const degPastStall = isStalled ? Math.abs(foilAoaDeg) - effStall : 0;

    const beta = Math.sqrt(Math.max(0.2, 1 - Math.min(0.7, foilMach) ** 2));
    const slope2dPerDeg = ((2 * Math.PI) / beta) * (Math.PI / 180);
    const alphaZero = cfg.alphaZeroLift ?? 0;
    const linear2dCl = slope2dPerDeg * (foilAoaDeg - alphaZero);
    const cl2d =
      sep.xSeparationUpper >= 0.999
        ? Math.max(-cfg.clMax, Math.min(cfg.clMax, linear2dCl))
        : linear2dCl * sep.kirchhoffLiftFactor;

    const cp = computeChordwiseCpAndLift({
      targetCl: cl2d,
      aoaDeg: foilAoaDeg,
      mach: foilMach,
      reynolds: foilReynolds,
      thicknessRatio: cfg.thicknessRatio ?? 0.12,
      camberRatio: cfg.camberRatio ?? 0,
      flapsDeg: 0,
      xSeparationUpper: sep.xSeparationUpper,
      isStalled,
      degPastStall,
    });

    const xfoilStations = getBenchmarkCpStations(dataset, foilAoaDeg);
    return { cfg, dataset, sep, isStalled, effStall, cl2d, cp, xfoilStations, beta };
  }, [foilId, foilAoaDeg, foilMach, foilReynolds]);

  const cpChartSpec = useMemo<D3LearningChartSpec>(() => {
    const allCp = [
      ...foilEval.cp.stations.map((s) => s.cpUpper),
      ...foilEval.cp.stations.map((s) => s.cpLower),
      ...foilEval.xfoilStations.map((s) => s.cpUpper),
      ...foilEval.xfoilStations.map((s) => s.cpLower),
    ];
    const minObserved = d3.min(allCp) ?? -2.5;
    const minCp = Math.min(-3.5, Number((minObserved - 0.3).toFixed(1)));
    const bisect = d3.bisector<(typeof foilEval.cp.stations)[number], number>((d) => d.xc).center;

    return {
      heightPx: 270,
      xDomain: [0, 1],
      xLabel: 'Chord Station x/c',
      yDomain: [minCp, 1.2],
      yLabel: 'Pressure Coefficient Cp',
      yInvert: true,
      series: [
        {
          name: 'Upper Surface (−Cp)',
          color: '#1769AA',
          width: 2.5,
          smooth: true,
          data: foilEval.cp.stations.map((s) => [s.xc, s.cpUpper]),
        },
        {
          name: 'Lower Surface (+Cp)',
          color: '#D97706',
          width: 2.2,
          smooth: true,
          data: foilEval.cp.stations.map((s) => [s.xc, s.cpLower]),
        },
        {
          name: 'XFOIL Upper Reference',
          color: '#059669',
          width: 1.6,
          dashed: 'dashed',
          smooth: true,
          showDots: 'circle',
          data: foilEval.xfoilStations.map((s) => [s.xc, s.cpUpper]),
        },
        {
          name: 'XFOIL Lower Reference',
          color: '#64748B',
          width: 1.4,
          dashed: 'dotted',
          smooth: true,
          showDots: 'diamond',
          data: foilEval.xfoilStations.map((s) => [s.xc, s.cpLower]),
        },
      ],
      formatProbe: (xcVal) => {
        const idx = Math.max(0, Math.min(foilEval.cp.stations.length - 1, bisect(foilEval.cp.stations, xcVal)));
        const st = foilEval.cp.stations[idx];
        return `x/c = ${st.xc.toFixed(3)} · Cp_upper = ${st.cpUpper.toFixed(3)} · Cp_lower = ${st.cpLower.toFixed(3)} · ΔCp = ${(st.cpLower - st.cpUpper).toFixed(3)}`;
      },
    };
  }, [foilEval]);

  const foilSvgGeometry = useMemo(() => {
    const m = foilId === 'naca2412' ? 0.02 : 0.0;
    const p = foilId === 'naca2412' ? 0.4 : 0.0;
    const t = 0.12;
    const upperPts: Array<[number, number]> = [];
    const lowerPts: Array<[number, number]> = [];
    const camberPts: Array<[number, number]> = [];
    const n = 40;

    for (let i = 0; i <= n; i++) {
      const beta = (Math.PI * i) / n;
      const x = 0.5 * (1 - Math.cos(beta));
      const yt =
        5 *
        t *
        (0.2969 * Math.sqrt(Math.max(1e-5, x)) -
          0.126 * x -
          0.3516 * x * x +
          0.2843 * x * x * x -
          0.1015 * x * x * x * x);
      let yc = 0;
      let dyc = 0;
      if (m > 0 && p > 0) {
        if (x < p) {
          yc = (m / (p * p)) * (2 * p * x - x * x);
          dyc = ((2 * m) / (p * p)) * (p - x);
        } else {
          yc = (m / ((1 - p) * (1 - p))) * (1 - 2 * p + 2 * p * x - x * x);
          dyc = ((2 * m) / ((1 - p) * (1 - p))) * (p - x);
        }
      }
      const theta = Math.atan(dyc);
      upperPts.push([x - yt * Math.sin(theta), yc + yt * Math.cos(theta)]);
      lowerPts.push([x + yt * Math.sin(theta), yc - yt * Math.cos(theta)]);
      camberPts.push([x, yc]);
    }

    const chordPx = 264;
    const cx = 195;
    const cy = 110;
    const rad = (foilAoaDeg * Math.PI) / 180;
    const cosA = Math.cos(rad);
    const sinA = Math.sin(rad);

    const project = (xc: number, yc: number): [number, number] => {
      const rx = (xc - 0.28) * chordPx;
      const ry = yc * chordPx;
      const xRot = rx * cosA + ry * sinA;
      const yRot = -rx * sinA + ry * cosA;
      return [cx + xRot, cy - yRot];
    };

    const allPts = [...upperPts, ...lowerPts.slice().reverse()].map(([x, y]) => project(x, y));
    const pathD = `M ${allPts.map(([px, py]) => `${px.toFixed(1)},${py.toFixed(1)}`).join(' L ')} Z`;
    const camberProjected = camberPts.map(([x, y]) => project(x, y));
    const camberD = `M ${camberProjected.map(([px, py]) => `${px.toFixed(1)},${py.toFixed(1)}`).join(' L ')}`;

    const lePt = project(0, 0);
    const tePt = project(1, 0);
    const chordD = `M ${lePt[0].toFixed(1)},${lePt[1].toFixed(1)} L ${tePt[0].toFixed(1)},${tePt[1].toFixed(1)}`;

    const trIdx = Math.min(n, Math.round(foilEval.cp.xTransitionUpper * n));
    const sepIdx = Math.min(n, Math.round(foilEval.cp.separationXc * n));
    const stagIdx = Math.min(n, Math.round(foilEval.cp.stagnationXc * n));

    const trPt = project(upperPts[trIdx][0], upperPts[trIdx][1]);
    const sepPt = project(upperPts[sepIdx][0], upperPts[sepIdx][1]);
    const stagPt = project(lowerPts[stagIdx][0], lowerPts[stagIdx][1]);

    // Smooth curved flow lines passing over and under the airfoil
    const upDeflect = Math.max(-18, Math.min(24, foilEval.cl2d * 14));
    const streamPaths = [
      `M 12 40 Q 170 ${38 - upDeflect * 0.75} 408 ${44 + upDeflect * 0.35}`,
      `M 12 72 Q 165 ${62 - upDeflect * 0.95} 408 ${78 + upDeflect * 0.55}`,
      `M 12 146 Q 170 ${156 - upDeflect * 0.35} 408 ${150 + upDeflect * 0.45}`,
      `M 12 178 Q 175 ${182 - upDeflect * 0.15} 408 ${180 + upDeflect * 0.25}`,
    ];

    const suctionArrows = [0.1, 0.25, 0.45, 0.68].map((xc) => {
      const idx = Math.min(n, Math.max(1, Math.round(xc * n)));
      const [bx, by] = project(upperPts[idx][0], upperPts[idx][1]);
      const st = foilEval.cp.stations.reduce((best, cur) =>
        Math.abs(cur.xc - xc) < Math.abs(best.xc - xc) ? cur : best
      );
      const mag = Math.min(34, Math.max(6, Math.abs(st.cpUpper) * 14));
      const nx = sinA;
      const ny = -cosA;
      return {
        x1: bx,
        y1: by,
        x2: bx + nx * mag,
        y2: by + ny * mag,
        isSuction: st.cpUpper < 0,
      };
    });

    return { pathD, camberD, chordD, trPt, sepPt, stagPt, suctionArrows, streamPaths };
  }, [foilId, foilAoaDeg, foilEval.cp, foilEval.cl2d]);

  // Module 3: Prandtl Finite-Wing Lifting-Line & Drag Polar
  const [llModel, setLlModel] = useState<'naca0012' | 'naca2412'>('naca2412');
  const [llAspectRatio, setLlAspectRatio] = useState<number>(6.88);
  const [llOswaldE, setLlOswaldE] = useState<number>(0.82);
  const [llCd0, setLlCd0] = useState<number>(0.008);
  const [llAoaDeg, setLlAoaDeg] = useState<number>(6.0);
  const [llChartMode, setLlChartMode] = useState<'lift-curve' | 'drag-polar'>('lift-curve');

  const liftingLineEval = useMemo(() => {
    const dataset = NACA_BENCHMARKS[llModel];
    const attachedPoints = dataset.polar.filter((pt) => pt.aoa >= -10 && pt.aoa <= 15);
    const sweep3d = attachedPoints.map((pt) => {
      const conv = convert2DBenchmarkToFiniteWing(pt, llAspectRatio, llOswaldE);
      const cd3d = llCd0 + (conv.cl3d * conv.cl3d) / (Math.PI * llOswaldE * llAspectRatio);
      return {
        aoa: pt.aoa,
        cl2d: pt.cl2d,
        cd2d: pt.cd2d,
        cl3d: conv.cl3d,
        cd3d: Number(cd3d.toFixed(4)),
      };
    });

    let cl2dOp = 0;
    for (let i = 0; i < sweep3d.length - 1; i++) {
      const a = sweep3d[i];
      const b = sweep3d[i + 1];
      if (llAoaDeg >= a.aoa && llAoaDeg <= b.aoa) {
        const t = (llAoaDeg - a.aoa) / Math.max(1e-6, b.aoa - a.aoa);
        cl2dOp = a.cl2d + (b.cl2d - a.cl2d) * t;
        break;
      }
    }
    const finiteFactor = llAspectRatio / (llAspectRatio + (2 * Math.PI) / (Math.PI * llOswaldE));
    const cl3dOp = cl2dOp * finiteFactor;

    const spanM = 11.0;
    const chordM = spanM / llAspectRatio;
    const fw = computeFiniteWingAerodynamics({
      wingspan_m: spanM,
      chord_m: chordM,
      oswaldEfficiency: llOswaldE,
      cl: cl3dOp,
      velocity_ms: 60,
      density_kg_m3: 1.225,
    });
    const cdTotal = llCd0 + fw.cdi;
    const ldOp = cdTotal > 1e-4 ? cl3dOp / cdTotal : 0;
    const ldMaxTheory = Math.sqrt((Math.PI * llOswaldE * llAspectRatio) / (4 * llCd0));

    return {
      dataset,
      sweep3d,
      finiteFactor,
      cl2dOp,
      cl3dOp,
      fw,
      cdTotal,
      ldOp,
      ldMaxTheory,
    };
  }, [llModel, llAspectRatio, llOswaldE, llCd0, llAoaDeg]);

  const llChartSpec = useMemo<D3LearningChartSpec>(() => {
    if (llChartMode === 'drag-polar') {
      const positiveSweep = liftingLineEval.sweep3d
        .filter((p) => p.aoa >= -4)
        .slice()
        .sort((a, b) => a.cd3d - b.cd3d);
      const maxCd = Math.max(0.08, Number(((d3.max(positiveSweep, (p) => p.cd3d) ?? 0.08) * 1.12).toFixed(3)));
      const bisect = d3.bisector<(typeof positiveSweep)[number], number>((d) => d.cd3d).center;

      return {
        heightPx: 295,
        xDomain: [0, maxCd],
        xLabel: 'Total Drag Coefficient CD = CD0 + CDi',
        xFormat: (v) => v.toFixed(3),
        yDomain: [-0.4, 1.5],
        yLabel: '3D Wing CL',
        series: [
          {
            name: `3D Drag Polar (AR = ${llAspectRatio.toFixed(1)}, e = ${llOswaldE.toFixed(2)})`,
            color: '#1769AA',
            width: 2.5,
            smooth: true,
            showDots: 'circle',
            data: positiveSweep.map((p) => [p.cd3d, p.cl3d]),
          },
          {
            name: '2D Section Polar',
            color: '#64748B',
            width: 1.8,
            dashed: 'dashed',
            smooth: true,
            data: positiveSweep.map((p) => [p.cd2d, p.cl2d]),
          },
        ],
        markers: [
          {
            name: 'Operating Point',
            color: '#D97706',
            x: Number(liftingLineEval.cdTotal.toFixed(4)),
            y: Number(liftingLineEval.cl3dOp.toFixed(3)),
            radius: 5.5,
          },
        ],
        formatProbe: (cdVal) => {
          const idx = Math.max(0, Math.min(positiveSweep.length - 1, bisect(positiveSweep, cdVal)));
          const pt = positiveSweep[idx];
          const ld = pt.cd3d > 1e-4 ? pt.cl3d / pt.cd3d : 0;
          return `α = ${pt.aoa.toFixed(1)}° · 3D CD = ${pt.cd3d.toFixed(4)} · 3D CL = ${pt.cl3d.toFixed(3)} · L/D = ${ld.toFixed(1)}`;
        },
      };
    }

    const bisect = d3.bisector<(typeof liftingLineEval.sweep3d)[number], number>((d) => d.aoa).center;
    return {
      heightPx: 295,
      xDomain: [-10, 15],
      xLabel: 'Angle of Attack α (°)',
      xFormat: (v) => `${v.toFixed(0)}°`,
      yDomain: [-1.2, 1.8],
      yLabel: 'Lift Coefficient CL',
      series: [
        {
          name: '2D Section (Infinite Span)',
          color: '#64748B',
          width: 2,
          dashed: 'dashed',
          smooth: true,
          data: liftingLineEval.sweep3d.map((p) => [p.aoa, p.cl2d]),
        },
        {
          name: `3D Finite Wing (AR = ${llAspectRatio.toFixed(1)})`,
          color: '#1769AA',
          width: 2.6,
          smooth: true,
          data: liftingLineEval.sweep3d.map((p) => [p.aoa, p.cl3d]),
        },
      ],
      markers: [
        {
          name: '3D Operating Point',
          color: '#1769AA',
          x: llAoaDeg,
          y: Number(liftingLineEval.cl3dOp.toFixed(3)),
          radius: 5.5,
        },
      ],
      formatProbe: (aoaVal) => {
        const idx = Math.max(0, Math.min(liftingLineEval.sweep3d.length - 1, bisect(liftingLineEval.sweep3d, aoaVal)));
        const pt = liftingLineEval.sweep3d[idx];
        return `α = ${pt.aoa.toFixed(1)}° · 2D Cl = ${pt.cl2d.toFixed(3)} · 3D CL = ${pt.cl3d.toFixed(3)} · 3D CD = ${pt.cd3d.toFixed(4)}`;
      },
    };
  }, [llAspectRatio, llOswaldE, llAoaDeg, llChartMode, liftingLineEval]);

  const ellipticSvgData = useMemo(() => {
    const cx = 210;
    const baseY = 118;
    const halfSpanPx = Math.min(165, Math.max(72, 48 + llAspectRatio * 7.2));
    const liftAmp = Math.max(-52, Math.min(70, liftingLineEval.cl3dOp * 56));

    const pts: Array<[number, number]> = [];
    for (let i = 0; i <= 40; i++) {
      const s = -1 + (2 * i) / 40;
      const gammaNorm = Math.sqrt(Math.max(0, 1 - s * s));
      pts.push([cx + s * halfSpanPx, baseY - liftAmp * gammaNorm]);
    }
    const curveD = `M ${pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' L ')}`;
    const fillD = `${curveD} L ${(cx + halfSpanPx).toFixed(1)},${baseY} L ${(cx - halfSpanPx).toFixed(1)},${baseY} Z`;
    return { cx, baseY, halfSpanPx, liftAmp, curveD, fillD };
  }, [llAspectRatio, liftingLineEval.cl3dOp]);

  // Module 4: Flat-Plate Skin Friction & Knowledge Check
  const [cfLogRe, setCfLogRe] = useState<number>(6.48);
  const [cfXc, setCfXc] = useState<number>(0.5);
  const [cfChartMode, setCfChartMode] = useState<'reynolds' | 'chordwise'>('reynolds');
  const selectedRe = useMemo(() => Math.pow(10, cfLogRe), [cfLogRe]);
  const selectedLocalRe = useMemo(() => Math.max(100, selectedRe * cfXc), [selectedRe, cfXc]);
  const flatPlateEval = useMemo(
    () => computeFlatPlateSkinFriction(selectedRe, selectedLocalRe),
    [selectedRe, selectedLocalRe]
  );

  const cfChartSpec = useMemo<D3LearningChartSpec>(() => {
    if (cfChartMode === 'chordwise') {
      const lamLocalPts: Array<[number, number]> = [];
      const turbLocalPts: Array<[number, number]> = [];
      for (let i = 1; i <= 20; i++) {
        const xc = i * 0.05;
        const reX = Math.max(100, selectedRe * xc);
        const cf = computeFlatPlateSkinFriction(selectedRe, reX);
        lamLocalPts.push([Number(xc.toFixed(2)), Number((cf.laminarLocalCf * 1000).toFixed(3))]);
        turbLocalPts.push([Number(xc.toFixed(2)), Number((cf.turbulentLocalCf * 1000).toFixed(3))]);
      }
      const maxLocal = Math.min(
        20,
        Math.max(5, Number(((d3.max(turbLocalPts, (p) => p[1]) ?? 8) * 1.15).toFixed(1)))
      );
      const bisect = d3.bisector<[number, number], number>((d) => d[0]).center;

      return {
        heightPx: 270,
        xDomain: [0.05, 1.0],
        xLabel: 'Station x/c Along Plate',
        xFormat: (v) => `${Math.round(v * 100)}%`,
        yDomain: [0, maxLocal],
        yLabel: 'Local Cf,x (×10⁻³)',
        series: [
          {
            name: 'Blasius Local Cf,x (×10³)',
            color: '#059669',
            width: 2.4,
            smooth: true,
            data: lamLocalPts,
          },
          {
            name: 'Schlichting Local Cf,x (×10³)',
            color: '#D97706',
            width: 2.4,
            smooth: true,
            data: turbLocalPts,
          },
        ],
        markers: [
          {
            name: 'Station (Laminar)',
            color: '#059669',
            x: cfXc,
            y: Number((flatPlateEval.laminarLocalCf * 1000).toFixed(3)),
            radius: 5,
          },
          {
            name: 'Station (Turbulent)',
            color: '#D97706',
            x: cfXc,
            y: Number((flatPlateEval.turbulentLocalCf * 1000).toFixed(3)),
            radius: 5,
          },
        ],
        formatProbe: (xcVal) => {
          const idx = Math.max(0, Math.min(lamLocalPts.length - 1, bisect(lamLocalPts, xcVal)));
          const xc = lamLocalPts[idx][0];
          return `x/c = ${(xc * 100).toFixed(0)}% · Re_x = ${(selectedRe * xc).toExponential(2)} · Lam Cf,x = ${lamLocalPts[idx][1].toFixed(3)}×10⁻³ · Turb Cf,x = ${turbLocalPts[idx][1].toFixed(3)}×10⁻³`;
        },
      };
    }

    const lamPts: Array<[number, number]> = [];
    const turbPts: Array<[number, number]> = [];
    for (let exp = 4.0; exp <= 8.001; exp += 0.2) {
      const r = Math.pow(10, exp);
      const cf = computeFlatPlateSkinFriction(r);
      lamPts.push([Number(exp.toFixed(2)), Number((cf.laminarMeanCf * 1000).toFixed(3))]);
      turbPts.push([Number(exp.toFixed(2)), Number((cf.turbulentMeanCf * 1000).toFixed(3))]);
    }
    const bisect = d3.bisector<[number, number], number>((d) => d[0]).center;

    return {
      heightPx: 270,
      xDomain: [4, 8],
      xTicks: 4,
      xLabel: 'log₁₀(Re)',
      xFormat: (v) => `10^${v}`,
      yDomain: [0, 14],
      yLabel: 'Mean Cf̄ (×10⁻³)',
      series: [
        {
          name: 'Blasius Laminar Cf̄ (×10³)',
          color: '#059669',
          width: 2.5,
          smooth: true,
          data: lamPts,
        },
        {
          name: 'Schlichting Turbulent Cf̄ (×10³)',
          color: '#D97706',
          width: 2.5,
          smooth: true,
          data: turbPts,
        },
      ],
      markers: [
        {
          name: 'Selected Re (Laminar)',
          color: '#059669',
          x: cfLogRe,
          y: Number((flatPlateEval.laminarMeanCf * 1000).toFixed(3)),
          radius: 5,
        },
        {
          name: 'Selected Re (Turbulent)',
          color: '#D97706',
          x: cfLogRe,
          y: Number((flatPlateEval.turbulentMeanCf * 1000).toFixed(3)),
          radius: 5,
        },
      ],
      formatProbe: (expVal) => {
        const idx = Math.max(0, Math.min(lamPts.length - 1, bisect(lamPts, expVal)));
        const exp = lamPts[idx][0];
        return `Re = 10^${exp.toFixed(1)} (${Math.pow(10, exp).toExponential(2)}) · Blasius Cf̄ = ${lamPts[idx][1].toFixed(3)}×10⁻³ · Schlichting Cf̄ = ${turbPts[idx][1].toFixed(3)}×10⁻³`;
      },
    };
  }, [cfChartMode, cfLogRe, cfXc, selectedRe, flatPlateEval]);

  // Quiz state
  const [quizAnswers, setQuizAnswers] = useState<Record<string, number>>({});
  const answeredCount = Object.keys(quizAnswers).length;
  const correctCount = QUIZ_QUESTIONS.filter((q) => quizAnswers[q.id] === q.correctIndex).length;

  const filteredReferences = useMemo(() => {
    if (refFilter === 'all') return REFERENCE_ARTICLES;
    return REFERENCE_ARTICLES.filter((r) => r.topic === refFilter);
  }, [refFilter]);

  const activeMeta = useMemo(
    () => MODULE_META.find((m) => m.id === activeModule) ?? MODULE_META[0],
    [activeModule]
  );

  const selectModuleAndScroll = (id: LearningModuleId) => {
    setActiveModule(id);
    workbenchRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleJumpToModuleSources = () => {
    setRefFilter(activeMeta.refTopic);
    referencesSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleLaunchBenchmarkIn3D = (model: 'naca0012' | 'naca2412', aoa: number) => {
    const match = computeBenchmarkMatchConditions(model, 3_000_000, 0.15);
    if (onApplyToWorkstation) {
      onApplyToWorkstation({
        modelType: model,
        aoaDeg: aoa,
        airspeedKts: Math.round(match.airspeed_kts),
        altitudeFt: match.altitude_ft,
        flapsDeg: 0,
      });
    }
    navigate('/');
  };

  const activeSnapshot = useMemo(() => {
    if (activeModule === 'atmosphere') {
      return {
        title: 'Standard Atmosphere State',
        primary: `M ${dimState.mach.toFixed(3)} · ${(altitudeM / 1000).toFixed(1)} km`,
        secondary: `ρ = ${isaState.density_kg_m3.toFixed(3)} kg/m³ · Re = ${dimState.reynolds.toExponential(2)}`,
      };
    }
    if (activeModule === 'cp-stall') {
      return {
        title: `${foilId.toUpperCase()} Section State`,
        primary: `CL ${foilEval.cp.clIntegrated.toFixed(3)} at α = ${foilAoaDeg.toFixed(1)}°`,
        secondary: foilEval.isStalled
          ? `▲ Post-stall separation (${(foilEval.cp.separationXc * 100).toFixed(0)}% chord)`
          : `● Attached flow (${foilEval.cp.suctionPercentage.toFixed(0)}% upper suction)`,
      };
    }
    if (activeModule === 'lifting-line') {
      return {
        title: `${llModel.toUpperCase()} Finite Wing`,
        primary: `L/D ${liftingLineEval.ldOp.toFixed(1)} · AR ${llAspectRatio.toFixed(1)}`,
        secondary: `3D CL = ${liftingLineEval.cl3dOp.toFixed(3)} · Downwash ε = ${liftingLineEval.fw.downwashAngle_deg.toFixed(2)}°`,
      };
    }
    return {
      title: 'Boundary Layer & Review',
      primary: `Re ${selectedRe.toExponential(1)} · ${correctCount}/${QUIZ_QUESTIONS.length} Quiz`,
      secondary: `Blasius Cf̄ = ${(flatPlateEval.laminarMeanCf * 1000).toFixed(3)}×10⁻³ · Schlichting ${(flatPlateEval.turbulentMeanCf * 1000).toFixed(3)}×10⁻³`,
    };
  }, [
    activeModule,
    dimState.mach,
    dimState.reynolds,
    altitudeM,
    isaState.density_kg_m3,
    foilId,
    foilEval,
    foilAoaDeg,
    llModel,
    liftingLineEval,
    llAspectRatio,
    selectedRe,
    correctCount,
    flatPlateEval,
  ]);

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)] flex flex-col font-sans">
      {/* 1. Clean 3-Zone Top Bar */}
      <header className="h-14 px-4 sm:px-6 border-b border-[var(--border)] bg-[var(--surface)] flex items-center justify-between gap-4 sm:gap-8 sticky top-0 z-30">
        <Link
          to="/"
          className="text-base sm:text-lg font-bold tracking-tight text-[#161A1D] whitespace-nowrap shrink-0 flex items-center gap-2.5"
        >
          <img src="/aerolab-logo.png" alt="AeroMatrix" className="h-6 w-auto object-contain shrink-0" />
          <span>AeroMatrix</span>
        </Link>

        <nav
          aria-label="Learning Modules"
          className="hidden lg:flex items-center gap-6 text-sm font-semibold text-[#5C6670]"
        >
          {MODULE_META.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => selectModuleAndScroll(item.id)}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
                activeModule === item.id
                  ? 'border-[#1769AA] text-[#1769AA]'
                  : 'border-transparent hover:text-[#161A1D]'
              }`}
            >
              {item.navLabel}
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              setRefFilter('all');
              referencesSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }}
            className="whitespace-nowrap shrink-0 py-1 border-b-2 border-transparent hover:text-[#161A1D] transition-colors cursor-pointer"
          >
            References
          </button>
        </nav>

        <div className="flex items-center gap-2.5 shrink-0">
          <Link
            to="/"
            className="px-4 py-2 rounded-lg bg-[#1769AA] hover:bg-[#12568C] text-white text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
          >
            <ArrowLeft weight="bold" className="w-3.5 h-3.5" />
            <span>Wind Tunnel</span>
          </Link>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="flex-1 w-full max-w-[1280px] mx-auto px-4 sm:px-6 py-6 sm:py-8 flex flex-col gap-7">
        {/* 2. Clean Editorial Hero */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch pb-6 border-b border-[var(--border)]">
          <div className="lg:col-span-8 flex flex-col justify-center">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs font-mono text-[#5C6670] mb-2">
              <span>Aerodynamics Learning Studio</span>
              <span aria-hidden="true">·</span>
              <span>Interactive Flight Physics</span>
              <span aria-hidden="true">·</span>
              <span>{REFERENCE_ARTICLES.length} Primary Papers</span>
            </div>
            <h1 className="text-2xl sm:text-4xl font-bold tracking-tight text-[#161A1D] leading-[1.15] [text-wrap:balance] max-w-3xl">
              How Airfoils, Wings &amp; Atmosphere Create Lift
            </h1>
            <p className="text-sm sm:text-[15px] text-[#5C6670] mt-3 leading-relaxed max-w-2xl">
              Adjust flight altitude, angle of attack, aspect ratio, and Reynolds number to watch pressure, circulation, and boundary layers respond in real time.
            </p>
          </div>

          <div className="lg:col-span-4 p-4 sm:p-5 rounded-xl bg-[var(--surface)] border border-[var(--border)] flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#5C6670]">{activeSnapshot.title}</span>
              <span className="text-[11px] font-mono text-[#1769AA]">{activeMeta.num} Live</span>
            </div>
            <div>
              <div className="text-lg sm:text-xl font-bold font-mono tabular-nums text-[#161A1D]">
                {activeSnapshot.primary}
              </div>
              <div className="text-xs font-mono tabular-nums text-[#5C6670] mt-1">
                {activeSnapshot.secondary}
              </div>
            </div>
            <div className="pt-2.5 border-t border-[var(--border)] flex items-center justify-between gap-3 text-xs">
              <button
                type="button"
                onClick={handleJumpToModuleSources}
                className="inline-flex items-center gap-1.5 font-semibold text-[#1769AA] hover:underline whitespace-nowrap cursor-pointer"
              >
                <BookOpenText weight="duotone" className="w-4 h-4" />
                <span>Topic References ↓</span>
              </button>
              <button
                type="button"
                onClick={() => handleLaunchBenchmarkIn3D(foilId, foilAoaDeg)}
                className="inline-flex items-center gap-1 font-semibold text-[#161A1D] hover:text-[#1769AA] whitespace-nowrap cursor-pointer transition-colors"
              >
                <span>Open 3D Tunnel</span>
                <ArrowUpRight weight="bold" className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </section>

        {/* 3. Interactive Module Switcher */}
        <div
          ref={workbenchRef}
          role="tablist"
          aria-label="Learning Studio Modules"
          className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] scroll-mt-16"
        >
          {MODULE_META.map((tab) => {
            const active = activeModule === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveModule(tab.id)}
                className={`px-3.5 py-2.5 rounded-lg text-xs font-semibold text-left flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-[#1769AA] text-white'
                    : 'text-[#5C6670] hover:text-[#161A1D] hover:bg-[var(--bg)]'
                }`}
              >
                <span className="font-mono opacity-80">{tab.num}</span>
                <span className="truncate">{tab.tabLabel}</span>
              </button>
            );
          })}
        </div>

        {/* MODULE 01: ISA ATMOSPHERE & COMPRESSIBILITY */}
        {activeModule === 'atmosphere' && (
          <section key="atmosphere" className="learn-panel-enter grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-4 p-5 rounded-xl bg-[var(--surface)] border border-[var(--border)] flex flex-col gap-5">
              <div>
                <h2 className="text-base font-bold text-[#161A1D] flex items-center gap-2">
                  <Gauge weight="duotone" className="w-4 h-4 text-[#1769AA]" />
                  <span>01. Flight Envelope</span>
                </h2>
                <p className="text-xs text-[#5C6670] mt-1 leading-relaxed">
                  Vary altitude (0–20 km), airspeed, and wing chord to see how density, viscosity, and compressibility scale together.
                </p>
              </div>

              <div className="flex flex-col gap-4">
                <label className="flex flex-col gap-2">
                  <div className="flex justify-between gap-2 text-xs font-semibold">
                    <span>Altitude h</span>
                    <span className="font-mono tabular-nums text-[#1769AA] whitespace-nowrap">
                      {altitudeM.toLocaleString()} m · {Math.round(altitudeM / ISA_CONSTANTS.FT_TO_M).toLocaleString()} ft
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={20000}
                    step={250}
                    value={altitudeM}
                    onChange={(e) => setAltitudeM(Number(e.target.value))}
                  />
                  <div className="grid grid-cols-4 gap-1.5 text-[11px] font-mono">
                    {[
                      { label: '0 km', val: 0 },
                      { label: '5 km', val: 5000 },
                      { label: '11 km', val: 11000 },
                      { label: '20 km', val: 20000 },
                    ].map((p) => (
                      <button
                        key={p.val}
                        type="button"
                        onClick={() => setAltitudeM(p.val)}
                        className={`py-1.5 rounded-md border transition-colors cursor-pointer ${
                          altitudeM === p.val
                            ? 'bg-[var(--accent-light)] border-[#1769AA] text-[#1769AA] font-bold'
                            : 'bg-[var(--bg)] border-[var(--border)] text-[#5C6670] hover:border-[#1769AA]'
                        }`}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </label>

                <label className="flex flex-col gap-1.5">
                  <div className="flex justify-between gap-2 text-xs font-semibold">
                    <span>True Airspeed V∞</span>
                    <span className="font-mono tabular-nums text-[#1769AA] whitespace-nowrap">
                      {velocityMs} m/s · {Math.round(velocityMs / ISA_CONSTANTS.KTS_TO_MS)} kts
                    </span>
                  </div>
                  <input
                    type="range"
                    min={15}
                    max={450}
                    step={5}
                    value={velocityMs}
                    onChange={(e) => setVelocityMs(Number(e.target.value))}
                  />
                </label>

                <label className="flex flex-col gap-1.5">
                  <div className="flex justify-between gap-2 text-xs font-semibold">
                    <span>Wing Chord c</span>
                    <span className="font-mono tabular-nums text-[#1769AA]">{chordM.toFixed(2)} m</span>
                  </div>
                  <input
                    type="range"
                    min={0.2}
                    max={8.0}
                    step={0.1}
                    value={chordM}
                    onChange={(e) => setChordM(Number(e.target.value))}
                  />
                </label>
              </div>

              <div className="pt-4 border-t border-[var(--border)] flex flex-col gap-2.5">
                <div className="text-xs font-semibold text-[#161A1D]">Flight Regime</div>
                {dimState.regimeWarnings.length === 0 ? (
                  <div className="flex items-start gap-2.5 text-xs text-emerald-900 bg-emerald-50/80 border border-emerald-200 rounded-lg p-3">
                    <CheckCircle weight="duotone" className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    <div>
                      <div className="font-semibold">Incompressible Subsonic Flow (M ≤ 0.30)</div>
                      <div className="text-[11px] text-emerald-800 mt-0.5 leading-relaxed">
                        Air density remains nearly constant across the airfoil, so standard Bernoulli pressure holds cleanly.
                      </div>
                    </div>
                  </div>
                ) : (
                  dimState.regimeWarnings.map((w) => (
                    <div
                      key={w.code}
                      className={`p-3 rounded-lg border text-xs flex items-start gap-2.5 ${
                        w.severity === 'critical'
                          ? 'bg-red-50/80 border-red-200 text-red-900'
                          : w.severity === 'warning'
                          ? 'bg-amber-50/80 border-amber-200 text-amber-900'
                          : 'bg-sky-50/80 border-sky-200 text-sky-900'
                      }`}
                    >
                      <WarningCircle weight="duotone" className="w-4 h-4 shrink-0 mt-0.5" />
                      <div>
                        <div className="font-semibold">{w.title}</div>
                        <div className="text-[11px] opacity-90 mt-0.5 leading-relaxed">{w.detail}</div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="lg:col-span-8 flex flex-col gap-5">
              {/* Unified Hairline KPI Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[var(--border)] rounded-xl bg-[var(--surface)] border border-[var(--border)]">
                {[
                  {
                    label: 'Temperature T',
                    val: `${isaState.temperature_K.toFixed(2)} K`,
                    sub: `${(isaState.temperature_K - 273.15).toFixed(1)} °C · ${altitudeM <= 11000 ? 'Troposphere' : 'Stratosphere'}`,
                  },
                  {
                    label: 'Air Density ρ',
                    val: `${isaState.density_kg_m3.toFixed(4)} kg/m³`,
                    sub: `P = ${(isaState.pressure_Pa / 1000).toFixed(2)} kPa`,
                  },
                  {
                    label: 'Mach Number',
                    val: `M ${dimState.mach.toFixed(3)}`,
                    sub: `a = ${isaState.speedOfSound_ms.toFixed(1)} m/s · β⁻¹ ×${dimState.prandtlGlauertFactor.toFixed(3)}`,
                  },
                  {
                    label: 'Reynolds & q∞',
                    val: dimState.reynolds.toExponential(2),
                    sub: `q∞ = ${(dimState.dynamicPressure_Pa / 1000).toFixed(2)} kPa`,
                  },
                ].map((m) => (
                  <div key={m.label} className="p-3.5 sm:p-4 flex flex-col justify-between gap-1">
                    <span className="text-[11px] font-semibold text-[#5C6670]">{m.label}</span>
                    <span className="text-base sm:text-lg font-bold font-mono tabular-nums text-[#161A1D]">
                      {m.val}
                    </span>
                    <span className="text-[11px] font-mono tabular-nums text-[#5C6670] break-words">
                      {m.sub}
                    </span>
                  </div>
                ))}
              </div>

              <div className="p-4 sm:p-5 rounded-xl bg-[var(--surface)] border border-[var(--border)] flex flex-col gap-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-[#161A1D]">
                    Standard Atmosphere Profile (0–20 km)
                  </h3>
                  <span className="text-xs font-mono tabular-nums text-[#5C6670]">
                    Viscosity μ = {isaState.dynamicViscosity_Pa_s.toExponential(3)} Pa·s
                  </span>
                </div>

                <D3LearningChart spec={isaChartSpec} ariaLabel="Standard Atmosphere Profile Chart" />

                {/* Clean Hairline Equations Strip (No nested boxes) */}
                <div className="pt-4 border-t border-[var(--border)] grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div className="flex flex-col gap-1">
                    <div className="font-semibold text-[#161A1D]">Hydrostatic Lapse &amp; Ideal Gas</div>
                    <div className="font-mono text-[11px] text-[#5C6670]">
                      {altitudeM <= 11000
                        ? `T = 288.15 − 0.0065·h = ${isaState.temperature_K.toFixed(2)} K`
                        : `Isothermal Lower Stratosphere: T₁₁ = 216.65 K`}
                    </div>
                    <div className="font-mono text-[11px] text-[#1769AA] tabular-nums">
                      ρ = P/(R·T) = {isaState.density_kg_m3.toFixed(4)} kg/m³ · a = {isaState.speedOfSound_ms.toFixed(1)} m/s
                    </div>
                  </div>
                  <div className="flex flex-col gap-1 sm:border-l sm:border-[var(--border)] sm:pl-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#161A1D]">Sutherland Viscosity &amp; Compressibility</span>
                      <button
                        type="button"
                        onClick={handleJumpToModuleSources}
                        className="text-[11px] font-semibold text-[#1769AA] hover:underline whitespace-nowrap cursor-pointer"
                      >
                        Sources →
                      </button>
                    </div>
                    <div className="font-mono text-[11px] text-[#5C6670]">
                      μ = 1.458×10⁻⁶·T¹·⁵/(T + 110.4) = {isaState.dynamicViscosity_Pa_s.toExponential(3)} Pa·s
                    </div>
                    <div className="font-mono text-[11px] text-[#1769AA] tabular-nums">
                      Cp,corr = Cp,0 / √(1 − M²) · Factor = ×{dimState.prandtlGlauertFactor.toFixed(3)}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* MODULE 02: SURFACE Cp(x/c), KUTTA CLOSURE & STALL */}
        {activeModule === 'cp-stall' && (
          <section key="cp-stall" className="learn-panel-enter grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-4 p-5 rounded-xl bg-[var(--surface)] border border-[var(--border)] flex flex-col gap-5">
              <div>
                <h2 className="text-base font-bold text-[#161A1D] flex items-center gap-2">
                  <Wind weight="duotone" className="w-4 h-4 text-[#1769AA]" />
                  <span>02. Airfoil Pressure &amp; Stall</span>
                </h2>
                <p className="text-xs text-[#5C6670] mt-1 leading-relaxed">
                  See how camber, angle of attack, Mach number, and Reynolds number shape surface pressure and stall onset.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {(['naca0012', 'naca2412'] as const).map((id) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setFoilId(id)}
                    className={`py-2 px-3 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                      foilId === id
                        ? 'bg-[#1769AA] border-[#1769AA] text-white'
                        : 'bg-[var(--bg)] border-[var(--border)] text-[#161A1D] hover:border-[#1769AA]'
                    }`}
                  >
                    {id === 'naca0012' ? 'NACA 0012 (Sym)' : 'NACA 2412 (2% Camber)'}
                  </button>
                ))}
              </div>

              <div className="flex flex-col gap-4">
                <label className="flex flex-col gap-1.5">
                  <div className="flex justify-between text-xs font-semibold">
                    <span>Angle of Attack α</span>
                    <span className="font-mono tabular-nums text-[#1769AA]">
                      {foilAoaDeg >= 0 ? '+' : ''}
                      {foilAoaDeg.toFixed(1)}°
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-12}
                    max={22}
                    step={0.5}
                    value={foilAoaDeg}
                    onChange={(e) => setFoilAoaDeg(Number(e.target.value))}
                  />
                </label>

                <label className="flex flex-col gap-1.5">
                  <div className="flex justify-between text-xs font-semibold">
                    <span>Freestream Mach M∞</span>
                    <span className="font-mono tabular-nums text-[#1769AA]">{foilMach.toFixed(2)}</span>
                  </div>
                  <input
                    type="range"
                    min={0.05}
                    max={0.7}
                    step={0.01}
                    value={foilMach}
                    onChange={(e) => setFoilMach(Number(e.target.value))}
                  />
                </label>

                <label className="flex flex-col gap-1.5">
                  <div className="flex justify-between text-xs font-semibold">
                    <span>Reynolds Number Re</span>
                    <span className="font-mono tabular-nums text-[#1769AA]">
                      {(foilReynolds / 1e6).toFixed(1)}×10⁶
                    </span>
                  </div>
                  <input
                    type="range"
                    min={500_000}
                    max={9_000_000}
                    step={250_000}
                    value={foilReynolds}
                    onChange={(e) => setFoilReynolds(Number(e.target.value))}
                  />
                </label>
              </div>

              <button
                type="button"
                onClick={() => {
                  setFoilMach(0.15);
                  setFoilReynolds(3_000_000);
                  setFoilAoaDeg(6.0);
                }}
                className="w-full py-2 px-3 rounded-lg bg-[var(--bg)] hover:bg-[var(--accent-light)] border border-[var(--border)] hover:border-[#1769AA] text-[#161A1D] text-xs font-semibold cursor-pointer transition-colors"
              >
                Reset to Wind-Tunnel Baseline (Re 3.0×10⁶, M 0.15)
              </button>

              {/* Hairline Readouts */}
              <div className="pt-4 border-t border-[var(--border)] text-xs font-mono tabular-nums flex flex-col gap-2">
                <div className="flex justify-between gap-2">
                  <span className="text-[#5C6670]">Upper + Lower Lift:</span>
                  <span className="font-bold text-[#161A1D]">
                    {foilEval.cp.clUpper.toFixed(3)} + {foilEval.cp.clLower.toFixed(3)} = {foilEval.cp.clIntegrated.toFixed(3)}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#5C6670]">Kutta TE |ΔCp(1)|:</span>
                  <span className="font-semibold text-emerald-700">{foilEval.cp.kuttaTeDeltaCp.toFixed(4)}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#5C6670]">Kirchhoff Separation K_sep:</span>
                  <span className="font-semibold text-[#161A1D]">
                    {foilEval.sep.kirchhoffLiftFactor.toFixed(3)}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#5C6670]">Effective Stall Angle:</span>
                  <span className="font-semibold text-[#161A1D]">
                    ±{foilEval.effStall.toFixed(1)}°
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => handleLaunchBenchmarkIn3D(foilId, foilAoaDeg)}
                className="w-full py-2.5 px-4 rounded-lg bg-[#1769AA] hover:bg-[#12568C] text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <Play weight="fill" className="w-3.5 h-3.5" />
                <span>Test {foilId.toUpperCase()} in 3D Wind Tunnel</span>
              </button>
            </div>

            <div className="lg:col-span-8 flex flex-col gap-5">
              {/* Unified 4-KPI Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[var(--border)] rounded-xl bg-[var(--surface)] border border-[var(--border)]">
                <div className="p-3.5 flex flex-col gap-1">
                  <span className="text-[11px] font-semibold text-[#5C6670]">Integrated 2D Cl</span>
                  <span className="text-lg font-bold font-mono tabular-nums text-[#161A1D]">
                    {foilEval.cp.clIntegrated.toFixed(3)}
                  </span>
                </div>
                <div className="p-3.5 flex flex-col gap-1">
                  <span className="text-[11px] font-semibold text-[#5C6670]">Upper Suction Share</span>
                  <span className="text-lg font-bold font-mono tabular-nums text-[#1769AA]">
                    {foilEval.cp.suctionPercentage.toFixed(1)}%
                  </span>
                </div>
                <div className="p-3.5 flex flex-col gap-1">
                  <span className="text-[11px] font-semibold text-[#5C6670]">Boundary State</span>
                  <span
                    className={`text-sm font-bold font-mono ${
                      foilEval.isStalled ? 'text-red-700' : 'text-emerald-700'
                    }`}
                  >
                    {foilEval.isStalled ? '▲ Post-Stall' : '● Attached'}
                  </span>
                </div>
                <div className="p-3.5 flex flex-col gap-1">
                  <span className="text-[11px] font-semibold text-[#5C6670]">x_tr / x_sep (Upper)</span>
                  <span className="text-sm font-bold font-mono tabular-nums text-[#161A1D]">
                    {(foilEval.cp.xTransitionUpper * 100).toFixed(0)}% / {(foilEval.cp.separationXc * 100).toFixed(0)}%
                  </span>
                </div>
              </div>

              {/* Animated Section Geometry Diagram */}
              <div className="p-4 sm:p-5 rounded-xl bg-[var(--surface)] border border-[var(--border)] flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-[#161A1D]">
                    Airfoil Section, Streamlines &amp; Pressure Vectors
                  </h3>
                  <span className="text-xs font-mono text-[#5C6670]">
                    {foilId.toUpperCase()} · α = {foilAoaDeg.toFixed(1)}°
                  </span>
                </div>
                <svg viewBox="0 0 420 210" className="w-full h-[200px] rounded-lg bg-[var(--bg)] border border-[var(--border)]">
                  {/* Animated incoming streamlines */}
                  {foilSvgGeometry.streamPaths.map((d, i) => (
                    <path
                      key={i}
                      d={d}
                      fill="none"
                      stroke="#94A3B8"
                      strokeWidth="1.2"
                      className="airflow-streamline"
                      opacity="0.7"
                    />
                  ))}
                  {/* Upper suction / pressure vectors */}
                  {foilSvgGeometry.suctionArrows.map((arr, idx) => (
                    <g key={idx} stroke={arr.isSuction ? '#0284C7' : '#D97706'} strokeWidth="1.4" opacity="0.9">
                      <line x1={arr.x1} y1={arr.y1} x2={arr.x2} y2={arr.y2} />
                      <circle cx={arr.x2} cy={arr.y2} r="1.8" fill={arr.isSuction ? '#0284C7' : '#D97706'} />
                    </g>
                  ))}
                  {/* Chord and mean camber lines */}
                  <path d={foilSvgGeometry.chordD} stroke="#94A3B8" strokeWidth="1" strokeDasharray="3 3" fill="none" />
                  <path d={foilSvgGeometry.camberD} stroke="#059669" strokeWidth="1.1" strokeDasharray="2 2" fill="none" />
                  {/* Airfoil section */}
                  <path
                    d={foilSvgGeometry.pathD}
                    fill="rgba(23, 105, 170, 0.14)"
                    stroke="#1769AA"
                    strokeWidth="2.1"
                  />
                  <circle cx={foilSvgGeometry.stagPt[0]} cy={foilSvgGeometry.stagPt[1]} r="4.5" fill="#F59E0B" stroke="#FFFFFF" strokeWidth="1.2" />
                  <circle cx={foilSvgGeometry.trPt[0]} cy={foilSvgGeometry.trPt[1]} r="4.5" fill="#059669" stroke="#FFFFFF" strokeWidth="1.2" />
                  {foilEval.cp.separationXc < 0.99 && (
                    <circle cx={foilSvgGeometry.sepPt[0]} cy={foilSvgGeometry.sepPt[1]} r="4.5" fill="#DC2626" stroke="#FFFFFF" strokeWidth="1.2" />
                  )}
                </svg>

                <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-[11px] font-mono text-[#5C6670]">
                  <span className="text-amber-700">Stagnation: {(foilEval.cp.stagnationXc * 100).toFixed(1)}% c</span>
                  <span className="text-emerald-700">Transition x_tr: {(foilEval.cp.xTransitionUpper * 100).toFixed(0)}% c</span>
                  {foilEval.cp.separationXc < 0.99 && (
                    <span className="text-red-700">Separation x_sep: {(foilEval.cp.separationXc * 100).toFixed(1)}% c</span>
                  )}
                  <span className="text-[#0284C7]">Arrows: Upper Suction (−Cp)</span>
                </div>
              </div>

              {/* Live Cp(x/c) Chart */}
              <div className="p-4 sm:p-5 rounded-xl bg-[var(--surface)] border border-[var(--border)] flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-[#161A1D]">
                    Chordwise Pressure Distribution Cp(x/c) vs. XFOIL
                  </h3>
                  <span className="text-xs font-mono text-[#5C6670]">
                    Compressibility β⁻¹ ×{(1 / foilEval.beta).toFixed(3)}
                  </span>
                </div>

                <D3LearningChart spec={cpChartSpec} ariaLabel="Chordwise Pressure Coefficient Cp Chart" />

                <div className="pt-3 border-t border-[var(--border)] flex flex-wrap items-center justify-between gap-2 text-xs text-[#5C6670]">
                  <span>
                    Lift integrates <span className="font-mono text-[#161A1D]">CL = ∫(Cp,lower − Cp,upper) d(x/c)</span> with Kirchhoff trailing-edge separation factor.
                  </span>
                  <button
                    type="button"
                    onClick={handleJumpToModuleSources}
                    className="font-semibold text-[#1769AA] hover:underline whitespace-nowrap cursor-pointer"
                  >
                    NACA TR-824 &amp; XFOIL sources →
                  </button>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* MODULE 03: PRANDTL FINITE-WING LIFTING-LINE */}
        {activeModule === 'lifting-line' && (
          <section key="lifting-line" className="learn-panel-enter grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-4 p-5 rounded-xl bg-[var(--surface)] border border-[var(--border)] flex flex-col gap-5">
              <div>
                <h2 className="text-base font-bold text-[#161A1D] flex items-center gap-2">
                  <CompassRose weight="duotone" className="w-4 h-4 text-[#1769AA]" />
                  <span>03. Finite-Wing Planform</span>
                </h2>
                <p className="text-xs text-[#5C6670] mt-1 leading-relaxed">
                  Explore how wingspan Aspect Ratio AR and span efficiency e convert 2D airfoil sections into 3D finite wings.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {(['naca0012', 'naca2412'] as const).map((id) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      setLlModel(id);
                      setLlCd0(AIRCRAFT_MODELS[id].cd0);
                    }}
                    className={`py-2 px-3 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
                      llModel === id
                        ? 'bg-[#1769AA] border-[#1769AA] text-white'
                        : 'bg-[var(--bg)] border-[var(--border)] text-[#161A1D] hover:border-[#1769AA]'
                    }`}
                  >
                    {id.toUpperCase()}
                  </button>
                ))}
              </div>

              <div className="flex flex-col gap-4">
                <label className="flex flex-col gap-2">
                  <div className="flex justify-between text-xs font-semibold">
                    <span>Aspect Ratio AR = b² / S</span>
                    <span className="font-mono tabular-nums text-[#1769AA]">{llAspectRatio.toFixed(2)}</span>
                  </div>
                  <input
                    type="range"
                    min={3.0}
                    max={18.0}
                    step={0.2}
                    value={llAspectRatio}
                    onChange={(e) => setLlAspectRatio(Number(e.target.value))}
                  />
                  <div className="grid grid-cols-3 gap-1.5 text-[11px] font-mono">
                    {[
                      { label: 'Stubby 4.0', val: 4.0 },
                      { label: 'Trainer 6.9', val: 6.88 },
                      { label: 'Glider 16', val: 16.0 },
                    ].map((p) => (
                      <button
                        key={p.val}
                        type="button"
                        onClick={() => setLlAspectRatio(p.val)}
                        className={`py-1.5 rounded-md border transition-colors cursor-pointer ${
                          Math.abs(llAspectRatio - p.val) < 0.05
                            ? 'bg-[var(--accent-light)] border-[#1769AA] text-[#1769AA] font-bold'
                            : 'bg-[var(--bg)] border-[var(--border)] text-[#5C6670] hover:border-[#1769AA]'
                        }`}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </label>

                <label className="flex flex-col gap-1.5">
                  <div className="flex justify-between text-xs font-semibold">
                    <span>Oswald Efficiency e</span>
                    <span className="font-mono tabular-nums text-[#1769AA]">{llOswaldE.toFixed(2)}</span>
                  </div>
                  <input
                    type="range"
                    min={0.6}
                    max={0.98}
                    step={0.01}
                    value={llOswaldE}
                    onChange={(e) => setLlOswaldE(Number(e.target.value))}
                  />
                </label>

                <label className="flex flex-col gap-1.5">
                  <div className="flex justify-between text-xs font-semibold">
                    <span>Angle of Attack α</span>
                    <span className="font-mono tabular-nums text-[#1769AA]">
                      {llAoaDeg >= 0 ? '+' : ''}
                      {llAoaDeg.toFixed(1)}°
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-8}
                    max={14}
                    step={0.5}
                    value={llAoaDeg}
                    onChange={(e) => setLlAoaDeg(Number(e.target.value))}
                  />
                </label>
              </div>

              <div className="pt-4 border-t border-[var(--border)] text-xs font-mono tabular-nums flex flex-col gap-2">
                <div className="flex justify-between">
                  <span className="text-[#5C6670]">Finite Lift Factor:</span>
                  <span className="font-bold text-[#161A1D]">×{liftingLineEval.finiteFactor.toFixed(3)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#5C6670]">2D Cl → 3D CL:</span>
                  <span className="font-bold text-[#1769AA]">
                    {liftingLineEval.cl2dOp.toFixed(3)} → {liftingLineEval.cl3dOp.toFixed(3)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#5C6670]">Induced Drag CDi:</span>
                  <span className="font-semibold text-amber-700">
                    {liftingLineEval.fw.cdi.toFixed(4)} (Total {liftingLineEval.cdTotal.toFixed(4)})
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#5C6670]">Operating L/D (Max):</span>
                  <span className="font-semibold text-emerald-700">
                    {liftingLineEval.ldOp.toFixed(1)} ({liftingLineEval.ldMaxTheory.toFixed(1)})
                  </span>
                </div>
              </div>
            </div>

            <div className="lg:col-span-8 flex flex-col gap-5">
              {/* Unified 3-Metric Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-[var(--border)] rounded-xl bg-[var(--surface)] border border-[var(--border)] text-xs font-mono tabular-nums">
                <div className="p-4">
                  <div className="text-[#5C6670] font-sans font-semibold">Induced Angle αi / Downwash ε</div>
                  <div className="text-base sm:text-lg font-bold text-[#161A1D] mt-1">
                    {liftingLineEval.fw.inducedAlpha_deg.toFixed(2)}° / {liftingLineEval.fw.downwashAngle_deg.toFixed(2)}°
                  </div>
                </div>
                <div className="p-4">
                  <div className="text-[#5C6670] font-sans font-semibold">Elliptic Peak Circulation Γ₀</div>
                  <div className="text-base sm:text-lg font-bold text-[#1769AA] mt-1">
                    {liftingLineEval.fw.ellipticRootCirculation_m2_s.toFixed(1)} m²/s
                  </div>
                </div>
                <div className="p-4">
                  <div className="text-[#5C6670] font-sans font-semibold">Induced Drag Share CDi / CD</div>
                  <div className="text-base sm:text-lg font-bold text-amber-700 mt-1">
                    {liftingLineEval.cdTotal > 1e-5
                      ? ((liftingLineEval.fw.cdi / liftingLineEval.cdTotal) * 100).toFixed(1)
                      : '0.0'}
                    %
                  </div>
                </div>
              </div>

              {/* Lift Curve / Drag Polar Chart */}
              <div className="p-4 sm:p-5 rounded-xl bg-[var(--surface)] border border-[var(--border)] flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-[#161A1D]">
                    {llChartMode === 'lift-curve'
                      ? 'Prandtl Lifting-Line: 2D Airfoil vs. 3D Finite Wing'
                      : 'Finite-Wing Drag Polar: CD = CD0 + CL² / (π·e·AR)'}
                  </h3>
                  <div className="flex items-center gap-1 p-0.5 rounded-lg bg-[var(--bg)] border border-[var(--border)] text-xs font-semibold">
                    <button
                      type="button"
                      onClick={() => setLlChartMode('lift-curve')}
                      className={`px-3 py-1.5 rounded-md transition-colors cursor-pointer ${
                        llChartMode === 'lift-curve'
                          ? 'bg-[#1769AA] text-white'
                          : 'text-[#5C6670] hover:text-[#161A1D]'
                      }`}
                    >
                      CL vs. α
                    </button>
                    <button
                      type="button"
                      onClick={() => setLlChartMode('drag-polar')}
                      className={`px-3 py-1.5 rounded-md transition-colors cursor-pointer ${
                        llChartMode === 'drag-polar'
                          ? 'bg-[#1769AA] text-white'
                          : 'text-[#5C6670] hover:text-[#161A1D]'
                      }`}
                    >
                      Drag Polar
                    </button>
                  </div>
                </div>

                <D3LearningChart spec={llChartSpec} ariaLabel="Prandtl Lifting-Line Polar Chart" />
              </div>

              {/* Elliptic Circulation Diagram */}
              <div className="p-4 sm:p-5 rounded-xl bg-[var(--surface)] border border-[var(--border)] flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-[#161A1D]">
                    Elliptic Spanwise Lift Distribution Γ(y) &amp; Tip Vortices
                  </h3>
                  <button
                    type="button"
                    onClick={handleJumpToModuleSources}
                    className="text-xs font-semibold text-[#1769AA] hover:underline whitespace-nowrap cursor-pointer"
                  >
                    Prandtl NACA 116 &amp; Helmbold →
                  </button>
                </div>
                <svg viewBox="0 0 420 155" className="w-full h-[145px] rounded-lg bg-[var(--bg)] border border-[var(--border)]">
                  <line
                    x1={ellipticSvgData.cx - ellipticSvgData.halfSpanPx}
                    y1={ellipticSvgData.baseY}
                    x2={ellipticSvgData.cx + ellipticSvgData.halfSpanPx}
                    y2={ellipticSvgData.baseY}
                    stroke="#161A1D"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  />
                  <path d={ellipticSvgData.fillD} fill="rgba(23, 105, 170, 0.16)" />
                  <path d={ellipticSvgData.curveD} fill="none" stroke="#1769AA" strokeWidth="2.2" />
                  <line
                    x1={ellipticSvgData.cx}
                    y1={ellipticSvgData.baseY}
                    x2={ellipticSvgData.cx}
                    y2={ellipticSvgData.baseY - ellipticSvgData.liftAmp}
                    stroke="#1769AA"
                    strokeWidth="1.2"
                    strokeDasharray="3 2"
                  />
                  {[-1, 1].map((side) => {
                    const tx = ellipticSvgData.cx + side * ellipticSvgData.halfSpanPx;
                    const ty = ellipticSvgData.baseY;
                    return (
                      <g key={side} stroke="#D97706" strokeWidth="1.5" fill="none">
                        <path d={`M ${tx} ${ty - 10} A 10 10 0 1 ${side > 0 ? 1 : 0} ${tx} ${ty + 10}`} />
                        <circle cx={tx} cy={ty} r="3" fill="#D97706" />
                      </g>
                    );
                  })}
                  <text
                    x={ellipticSvgData.cx}
                    y={142}
                    textAnchor="middle"
                    fontSize="10"
                    fontFamily="JetBrains Mono, monospace"
                    fill="#5C6670"
                  >
                    Span y/b (−1 to +1) · AR = {llAspectRatio.toFixed(1)} · Downwash ε = {liftingLineEval.fw.downwashAngle_deg.toFixed(2)}°
                  </text>
                </svg>
              </div>
            </div>
          </section>
        )}

        {/* MODULE 04: FLAT-PLATE SKIN FRICTION & KNOWLEDGE CHECK */}
        {activeModule === 'boundary-quiz' && (
          <section key="boundary-quiz" className="learn-panel-enter flex flex-col gap-6">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-5 p-5 rounded-xl bg-[var(--surface)] border border-[var(--border)] flex flex-col gap-5">
                <div>
                  <h2 className="text-base font-bold text-[#161A1D] flex items-center gap-2">
                    <ArrowUpRight weight="duotone" className="w-4 h-4 text-[#1769AA]" />
                    <span>04. Boundary Layer &amp; Skin Friction</span>
                  </h2>
                  <p className="text-xs text-[#5C6670] mt-1 leading-relaxed">
                    Compare local shear Cf,x and plate-averaged Cf̄ across laminar Blasius and turbulent Schlichting boundary layers.
                  </p>
                </div>

                <div className="flex flex-col gap-4">
                  <label className="flex flex-col gap-1.5">
                    <div className="flex justify-between text-xs font-semibold">
                      <span>Chord Reynolds Number Re</span>
                      <span className="font-mono tabular-nums text-[#1769AA]">
                        {selectedRe.toExponential(2)}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={4.0}
                      max={8.0}
                      step={0.05}
                      value={cfLogRe}
                      onChange={(e) => setCfLogRe(Number(e.target.value))}
                    />
                  </label>

                  <label className="flex flex-col gap-1.5">
                    <div className="flex justify-between text-xs font-semibold">
                      <span>Chord Station x/c (for Local Cf,x)</span>
                      <span className="font-mono tabular-nums text-[#1769AA]">
                        {(cfXc * 100).toFixed(0)}% · Re_x = {selectedLocalRe.toExponential(2)}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.05}
                      max={1.0}
                      step={0.05}
                      value={cfXc}
                      onChange={(e) => setCfXc(Number(e.target.value))}
                    />
                  </label>
                </div>

                <div className="pt-4 border-t border-[var(--border)] text-xs font-mono tabular-nums grid grid-cols-2 gap-3">
                  <div>
                    <div className="text-[#5C6670] text-[11px] font-sans">Blasius Local Cf,x</div>
                    <div className="font-bold text-emerald-700 mt-0.5">{flatPlateEval.laminarLocalCf.toFixed(5)}</div>
                  </div>
                  <div>
                    <div className="text-[#5C6670] text-[11px] font-sans">Blasius Mean Cf̄</div>
                    <div className="font-bold text-emerald-700 mt-0.5">{flatPlateEval.laminarMeanCf.toFixed(5)}</div>
                  </div>
                  <div>
                    <div className="text-[#5C6670] text-[11px] font-sans">Schlichting Local Cf,x</div>
                    <div className="font-bold text-amber-700 mt-0.5">{flatPlateEval.turbulentLocalCf.toFixed(5)}</div>
                  </div>
                  <div>
                    <div className="text-[#5C6670] text-[11px] font-sans">Schlichting Mean Cf̄</div>
                    <div className="font-bold text-amber-700 mt-0.5">{flatPlateEval.turbulentMeanCf.toFixed(5)}</div>
                  </div>
                </div>

                <div className="pt-3 border-t border-[var(--border)] flex flex-wrap items-center justify-between gap-2 text-xs text-[#5C6670]">
                  <span>
                    Two-sided friction drag <span className="font-mono text-[#161A1D]">CD,f = {flatPlateEval.turbulentWingCdf.toFixed(5)}</span>
                  </span>
                  <button
                    type="button"
                    onClick={handleJumpToModuleSources}
                    className="font-semibold text-[#1769AA] hover:underline whitespace-nowrap cursor-pointer"
                  >
                    Blasius &amp; D2Q9 papers →
                  </button>
                </div>
              </div>

              <div className="lg:col-span-7 p-4 sm:p-5 rounded-xl bg-[var(--surface)] border border-[var(--border)] flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-[#161A1D]">
                    {cfChartMode === 'reynolds'
                      ? 'Mean Skin Friction Cf̄ vs. Reynolds Number'
                      : `Local Skin Friction Cf(x/c) Along Plate (Re = ${selectedRe.toExponential(2)})`}
                  </h3>
                  <div className="flex items-center gap-1 p-0.5 rounded-lg bg-[var(--bg)] border border-[var(--border)] text-xs font-semibold">
                    <button
                      type="button"
                      onClick={() => setCfChartMode('reynolds')}
                      className={`px-3 py-1.5 rounded-md transition-colors cursor-pointer ${
                        cfChartMode === 'reynolds'
                          ? 'bg-[#1769AA] text-white'
                          : 'text-[#5C6670] hover:text-[#161A1D]'
                      }`}
                    >
                      Mean vs. Re
                    </button>
                    <button
                      type="button"
                      onClick={() => setCfChartMode('chordwise')}
                      className={`px-3 py-1.5 rounded-md transition-colors cursor-pointer ${
                        cfChartMode === 'chordwise'
                          ? 'bg-[#1769AA] text-white'
                          : 'text-[#5C6670] hover:text-[#161A1D]'
                      }`}
                    >
                      Local Cf(x/c)
                    </button>
                  </div>
                </div>
                <D3LearningChart spec={cfChartSpec} ariaLabel="Skin Friction Chart" />
              </div>
            </div>

            {/* Clean Hairline Knowledge Check (Zero nested card clutter) */}
            <div className="p-5 sm:p-6 rounded-xl bg-[var(--surface)] border border-[var(--border)] flex flex-col gap-5">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[var(--border)]">
                <div className="flex items-center gap-2.5">
                  <GraduationCap weight="duotone" className="w-5 h-5 text-[#1769AA]" />
                  <div>
                    <h3 className="text-base font-bold text-[#161A1D]">
                      Aerodynamics Knowledge Check
                    </h3>
                    <p className="text-xs text-[#5C6670]">
                      Test your intuition on atmosphere scaling, compressibility, lifting-line, and boundary layers.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-4 text-xs font-mono tabular-nums">
                  <span className="font-semibold text-[#161A1D]">
                    {correctCount} / {QUIZ_QUESTIONS.length} Correct
                  </span>
                  {answeredCount > 0 && (
                    <button
                      type="button"
                      onClick={() => setQuizAnswers({})}
                      className="font-sans font-semibold text-[#1769AA] hover:underline cursor-pointer"
                    >
                      Reset
                    </button>
                  )}
                </div>
              </div>

              <div className="divide-y divide-[var(--border)]">
                {QUIZ_QUESTIONS.map((q, idx) => {
                  const chosen = quizAnswers[q.id];
                  const isAnswered = chosen !== undefined;
                  const isCorrect = chosen === q.correctIndex;

                  return (
                    <div
                      key={q.id}
                      className="py-5 first:pt-0 last:pb-0 flex flex-col gap-3"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-mono text-[#5C6670]">
                          Question {idx + 1} · {q.topic}
                        </span>
                        {isAnswered && (
                          <span
                            className={`text-xs font-semibold flex items-center gap-1.5 ${
                              isCorrect ? 'text-emerald-700' : 'text-red-700'
                            }`}
                          >
                            {isCorrect ? (
                              <>
                                <CheckCircle weight="fill" className="w-4 h-4" />
                                <span>Correct</span>
                              </>
                            ) : (
                              <>
                                <XCircle weight="fill" className="w-4 h-4" />
                                <span>Review Explanation</span>
                              </>
                            )}
                          </span>
                        )}
                      </div>

                      <p className="text-sm font-semibold text-[#161A1D] leading-snug max-w-4xl">
                        {q.prompt}
                      </p>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {q.options.map((opt, optIdx) => {
                          const selected = chosen === optIdx;
                          const rightOpt = optIdx === q.correctIndex;
                          let cls =
                            'bg-[var(--bg)] border-[var(--border)] text-[#161A1D] hover:border-[#1769AA] hover:bg-[var(--surface)]';
                          if (isAnswered) {
                            if (rightOpt) {
                              cls = 'bg-emerald-50 border-emerald-400 text-emerald-950 font-semibold';
                            } else if (selected) {
                              cls = 'bg-red-50 border-red-400 text-red-950';
                            } else {
                              cls = 'bg-[var(--bg)] border-[var(--border)] text-[#5C6670] opacity-75';
                            }
                          }
                          return (
                            <button
                              key={opt}
                              type="button"
                              onClick={() => setQuizAnswers((prev) => ({ ...prev, [q.id]: optIdx }))}
                              className={`p-3 rounded-lg border text-left text-xs transition-colors cursor-pointer leading-relaxed ${cls}`}
                            >
                              {opt}
                            </button>
                          );
                        })}
                      </div>

                      {isAnswered && (
                        <p className="text-xs text-[#5C6670] leading-relaxed pt-1 max-w-4xl">
                          <strong className="text-[#161A1D]">Explanation: </strong>
                          {q.explanation}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        )}

        {/* 4. FOUNDATIONAL RESEARCH & EQUATIONS */}
        <section
          ref={referencesSectionRef}
          aria-labelledby="references-heading"
          className="pt-7 border-t border-[var(--border)] flex flex-col gap-5 scroll-mt-16"
        >
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <div className="text-xs font-mono text-[#5C6670] mb-1">
                Foundational Papers · Wind-Tunnel Data · Core Equations
              </div>
              <h2 id="references-heading" className="text-xl sm:text-2xl font-bold text-[#161A1D] tracking-tight">
                Reference Articles &amp; Further Reading
              </h2>
              <p className="text-xs sm:text-sm text-[#5C6670] mt-1.5 max-w-2xl leading-relaxed">
                Explore the original NACA reports, boundary-layer papers, and aerodynamic studies behind every graph and calculation above.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[var(--surface)] border border-[var(--border)] shrink-0">
              {(
                [
                  { id: 'all', label: `All (${REFERENCE_ARTICLES.length})` },
                  { id: 'atmosphere', label: 'Atmosphere' },
                  { id: 'cp-stall', label: 'Airfoils & Stall' },
                  { id: 'lifting-line', label: 'Finite Wings' },
                  { id: 'boundary-cfd', label: 'Boundary Layer' },
                ] as const
              ).map((item) => {
                const active = refFilter === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setRefFilter(item.id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#1769AA] text-white'
                        : 'text-[#5C6670] hover:text-[#161A1D] hover:bg-[var(--bg)]'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {filteredReferences.map((ref, idx) => (
              <article
                key={ref.id}
                className="p-5 rounded-xl bg-[var(--surface)] border border-[var(--border)] flex flex-col justify-between gap-3.5"
              >
                <div className="flex flex-col gap-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono text-[#5C6670]">
                    <span>
                      {String(idx + 1).padStart(2, '0')}. {ref.topicLabel} · {ref.year}
                    </span>
                    <a
                      href={ref.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 font-sans font-semibold text-[#1769AA] hover:underline whitespace-nowrap shrink-0"
                    >
                      <span>{ref.sourceLabel}</span>
                      <ArrowSquareOut weight="bold" className="w-3.5 h-3.5" aria-hidden="true" />
                    </a>
                  </div>

                  <h3 className="text-base font-bold text-[#161A1D] leading-snug">
                    {ref.title}
                  </h3>

                  <div className="text-xs text-[#5C6670]">
                    <span className="font-semibold text-[#161A1D]">{ref.authors}</span>
                    <span aria-hidden="true"> · </span>
                    <span>{ref.publication}</span>
                  </div>

                  <div className="py-2 px-3 rounded-lg bg-[var(--bg)] font-mono text-[11px] text-[#1769AA] overflow-x-auto">
                    {ref.equation}
                  </div>

                  <p className="text-xs text-[#5C6670] leading-relaxed">
                    <strong className="text-[#161A1D]">Role in Flight Physics: </strong>
                    {ref.application}
                  </p>

                  <p className="text-xs text-[#5C6670] leading-relaxed">
                    <strong className="text-[#161A1D]">Key Takeaway: </strong>
                    {ref.keyTakeaway}
                  </p>
                </div>
              </article>
            ))}
          </div>
        </section>
      </main>

      {/* 5. Clean Quiet Footer */}
      <footer className="mt-auto py-3.5 px-4 sm:px-6 border-t border-[var(--border)] bg-[var(--surface)] flex flex-col sm:flex-row items-center justify-center sm:justify-between gap-1 sm:gap-2 text-[11px] text-[#5C6670] text-center sm:text-left">
        <span className="font-semibold text-[#161A1D]">AeroMatrix Learning Studio</span>
        <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5">
          <span className="font-medium text-[#161A1D]">Develop by Shadat Hossen Mahin</span>
          <span className="text-[var(--border)]" aria-hidden="true">·</span>
          <span className="font-mono">@2026</span>
        </div>
      </footer>
    </div>
  );
}
