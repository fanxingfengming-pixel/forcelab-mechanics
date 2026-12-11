import type { BucklingInput, BucklingSolution } from '../../types/buckling'
import { fixed } from '../../lib/format'

const VB_W = 760
const VB_H = 286
const PAD_L = 64
const PAD_R = 24
const TOP = 42
const BOTTOM = 232
const PLOT_W = VB_W - PAD_L - PAD_R
const PLOT_H = BOTTOM - TOP
const CURVE = '#0284C7'
const ACTUAL = '#EA580C'
const BASELINE = '#64748B'
const MUTED = '#94A3B8'
const LAMBDA_P = 100

export interface BucklingEulerChartProps {
  input: BucklingInput
  solution: BucklingSolution
  /** 方案 A 基准工况；当前工况始终标为方案 B */
  baseline?: { input: BucklingInput; solution: BucklingSolution } | null
}

export default function BucklingEulerChart({ input, solution, baseline }: BucklingEulerChartProps) {
  const curveSamples = solution.eulerCurve
  const firstSample = curveSamples[0]
  const lastSample = curveSamples[curveSamples.length - 1]
  const xMin = Math.min(20, firstSample.slenderness)
  const xMax = Math.max(
    lastSample.slenderness,
    solution.slenderness,
    baseline?.solution.slenderness ?? 0,
    LAMBDA_P * 1.2,
  )
  const xOf = (slenderness: number): number =>
    PAD_L + ((slenderness - xMin) / (xMax - xMin)) * PLOT_W

  const stressMpa = (pascal: number): number => pascal / 1e6
  // 纵轴聚焦当前工况与 λ=100 教学阈值，避免 λ→0 的极大应力把工况点压到坐标轴上。
  const rawYMax = Math.max(
    stressMpa(solution.criticalStress),
    stressMpa(solution.actualStress),
    baseline ? stressMpa(baseline.solution.criticalStress) : 0,
    baseline ? stressMpa(baseline.solution.actualStress) : 0,
    stressMpa((Math.PI ** 2 * input.E) / LAMBDA_P ** 2),
    1,
  )
  const yMax = rawYMax * 1.08
  const yOf = (stress: number): number => BOTTOM - (stressMpa(stress) / yMax) * PLOT_H

  const curvePath = curveSamples
    .map((sample, index) => {
      const x = xOf(sample.slenderness)
      const y = yOf(sample.criticalStress)
      return `${index === 0 ? 'M' : 'L'} ${x.toFixed(2)} ${y.toFixed(2)}`
    })
    .join(' ')

  const yTicks = Array.from({ length: 5 }, (_, index) => (yMax * index) / 4)
  const xTicks = Array.from({ length: 5 }, (_, index) => xMin + ((xMax - xMin) * index) / 4)
  const limitX = xOf(LAMBDA_P)
  const leftRegionWidth = limitX - PAD_L
  const pointSeries = [
    ...(baseline ? [{ id: 'A' as const, value: baseline.solution }] : []),
    { id: 'B' as const, value: solution },
  ]

  return (
    <div className="relative border-t border-hairline">
      <div className="flex items-start justify-between gap-3 px-4 pt-3">
        <div className="flex items-center gap-2">
          <span className="grid h-5 w-5 place-items-center rounded text-[10px] font-semibold text-white" style={{ backgroundColor: CURVE }}>
            ②
          </span>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="text-[12.5px] font-semibold text-ink">欧拉临界应力—柔度曲线</span>
              <span className="rounded bg-slate-100 px-1 py-0.5 text-[9.5px] text-slate-500">σ_cr–λ</span>
              <span className="rounded border border-brand/20 bg-brand/[0.05] px-1 py-0.5 text-[9.5px] font-medium text-brand">
                M6
              </span>
            </div>
            <div className="text-[10.5px] text-slate-400">
              E = {fixed(input.E / 1e9, 1)} GPa · 圆点 σ_cr · 菱形 σ = P/A · λ_p=100 为教学阈值（非规范）
            </div>
          </div>
        </div>
        <div className="shrink-0 text-right text-[10.5px] tabular-nums text-slate-500">
          <div className="font-semibold text-ink">方案 B · λ = {fixed(solution.slenderness, 3)}</div>
          <div>
            σ_cr = {fixed(stressMpa(solution.criticalStress), 3)} MPa · σ = {fixed(stressMpa(solution.actualStress), 3)} MPa
          </div>
          {baseline && <div className="text-[9.5px] text-slate-400">灰色空心点为方案 A</div>}
        </div>
      </div>

      <svg viewBox={`0 0 ${VB_W} ${VB_H}`} className="block w-full select-none" role="img" aria-label="欧拉临界应力与柔度关系图">
        <defs>
          <clipPath id="m6-euler-plot-clip">
            <rect x={PAD_L} y={TOP} width={PLOT_W} height={PLOT_H} />
          </clipPath>
        </defs>
        <rect x={PAD_L} y={TOP} width={leftRegionWidth} height={PLOT_H} fill="#F1F5F9" />
        <text
          x={PAD_L + 6}
          y={leftRegionWidth > 120 ? TOP + 16 : TOP + 32}
          fontSize={9.5}
          fill="#94A3B8"
        >
          中柔度/短粗杆
        </text>
        <text x={limitX + 8} y={TOP + 16} fontSize={9.5} fill={CURVE}>
          细长杆适用区
        </text>

        {yTicks.map((tick) => {
          const y = BOTTOM - (tick / yMax) * PLOT_H
          return (
            <g key={tick}>
              <line x1={PAD_L} y1={y} x2={PAD_L + PLOT_W} y2={y} stroke="#E8EEF3" strokeWidth={1} />
              <text
                x={PAD_L - 8}
                y={y}
                fontSize={9.5}
                fill={MUTED}
                textAnchor="end"
                dominantBaseline="middle"
                className="tabular-nums"
              >
                {fixed(tick, tick >= 100 ? 0 : 1)}
              </text>
            </g>
          )
        })}

        {xTicks.map((tick) => {
          const x = xOf(tick)
          return (
            <g key={tick}>
              <line x1={x} y1={TOP} x2={x} y2={BOTTOM} stroke="#F1F5F9" strokeWidth={1} />
              <text
                x={x}
                y={BOTTOM + 17}
                fontSize={9.5}
                fill={MUTED}
                textAnchor="middle"
                className="tabular-nums"
              >
                {fixed(tick, 0)}
              </text>
            </g>
          )
        })}

        <line x1={PAD_L} y1={BOTTOM} x2={PAD_L + PLOT_W} y2={BOTTOM} stroke="#94A3B8" strokeWidth={1.2} />
        <line x1={PAD_L} y1={TOP} x2={PAD_L} y2={BOTTOM} stroke="#94A3B8" strokeWidth={1.2} />
        <text x={18} y={TOP - 12} fontSize={10} fill="#64748B">σ / MPa</text>
        <text x={PAD_L + PLOT_W} y={BOTTOM + 36} fontSize={10} fill="#64748B" textAnchor="end">
          柔度 λ = μL / i
        </text>

        <line
          x1={limitX}
          y1={TOP}
          x2={limitX}
          y2={BOTTOM}
          stroke="#64748B"
          strokeWidth={1.2}
          strokeDasharray="5 4"
        />
        <text x={limitX} y={TOP - 7} fontSize={9.5} fill="#64748B" textAnchor="middle" className="tabular-nums">
          λ_p = 100
        </text>

        <path
          d={curvePath}
          fill="none"
          stroke={CURVE}
          strokeWidth={2.2}
          strokeLinejoin="round"
          clipPath="url(#m6-euler-plot-clip)"
        />

        {pointSeries.map(({ id, value }) => {
          const x = xOf(value.slenderness)
          const criticalY = yOf(value.criticalStress)
          const actualY = yOf(value.actualStress)
          const isBaseline = id === 'A'
          const labelX = x + (isBaseline ? -8 : 8)
          const labelAnchor = isBaseline ? 'end' : 'start'
          const actualLabelY = actualY < BOTTOM - 18 ? actualY + 16 : actualY - 9
          return (
            <g key={id} className="tabular-nums">
              <circle
                cx={x}
                cy={criticalY}
                r={isBaseline ? 4 : 4.5}
                fill={isBaseline ? '#fff' : CURVE}
                stroke={isBaseline ? BASELINE : '#fff'}
                strokeWidth={1.6}
              />
              <text
                x={labelX}
                y={criticalY - 9}
                fontSize={9.5}
                fill={isBaseline ? BASELINE : CURVE}
                textAnchor={labelAnchor}
                fontWeight={isBaseline ? 400 : 600}
              >
                {id} σcr
              </text>

              <polygon
                points={`${x},${actualY - 5} ${x + 5},${actualY} ${x},${actualY + 5} ${x - 5},${actualY}`}
                fill={isBaseline ? '#fff' : ACTUAL}
                stroke={isBaseline ? BASELINE : '#fff'}
                strokeWidth={1.5}
              />
              <text
                x={labelX}
                y={actualLabelY}
                fontSize={9.5}
                fill={isBaseline ? BASELINE : ACTUAL}
                textAnchor={labelAnchor}
                fontWeight={isBaseline ? 400 : 600}
              >
                {id} σ
              </text>
            </g>
          )
        })}
      </svg>
    </div>
  )
}
