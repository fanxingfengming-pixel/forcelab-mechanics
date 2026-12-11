import type { AxialSolution, AxialSectionValues } from '../../types/axial'
import { fixed, fmtElongation, fmtForce } from '../../lib/format'
import {
  GRID_FRACTIONS,
  PAD_L,
  PLOT_W,
  VB_W,
  dataTicks,
  includeZero,
  pointerToDomainX,
  xToPx,
} from './geometry'

export type AxialChartKind = 'force' | 'displacement'

interface AxialChartProps {
  kind: AxialChartKind
  solution: AxialSolution
  L: number
  cursorX: number | null
  cursorValues: AxialSectionValues | null
  onCursor: (x: number | null) => void
  /** 方案 A 基准解 */
  baseline?: { solution: AxialSolution; L: number } | null
}

const CONFIG: Record<
  AxialChartKind,
  { index: string; title: string; symbol: string; yUnit: string; height: number; padBottom: number; stroke: string }
> = {
  force: { index: '②', title: '轴力图', symbol: 'N(x)', yUnit: 'kN', height: 168, padBottom: 16, stroke: '#0284C7' },
  displacement: {
    index: '③',
    title: '轴向位移图',
    symbol: 'u(x)',
    yUnit: 'mm',
    height: 196,
    padBottom: 34,
    stroke: '#4F46E5',
  },
}

export default function AxialChart({
  kind,
  solution,
  L,
  cursorX,
  cursorValues,
  onCursor,
  baseline,
}: AxialChartProps) {
  const cfg = CONFIG[kind]
  const isDisp = kind === 'displacement'
  const top = 14
  const bottom = cfg.height - cfg.padBottom
  const plotH = bottom - top

  const valueOf = (sample: AxialSolution['samples'][number]): number =>
    kind === 'force' ? sample.N : sample.u

  const values = solution.samples.map(valueOf)
  const baselineValues = baseline ? baseline.solution.samples.map(valueOf) : []
  const rawMin = Math.min(...values, ...baselineValues, 0)
  const rawMax = Math.max(...values, ...baselineValues, 0)
  const domain = includeZero(rawMin, rawMax, 0.16)
  const yOf = (value: number): number => top + ((domain[1] - value) / (domain[1] - domain[0])) * plotH

  const ticks = dataTicks(rawMin, rawMax)
  const tickText = (value: number) => (isDisp ? fixed(value * 1e3, 2) : fixed(value / 1e3, 2))

  const points = solution.samples.map((sample) => `${xToPx(sample.x, L).toFixed(2)} ${yOf(valueOf(sample)).toFixed(2)}`)
  const linePath = `M ${points.join(' L ')}`
  const areaPath = `${linePath} L ${xToPx(L, L).toFixed(2)} ${yOf(0).toFixed(2)} L ${xToPx(0, L).toFixed(2)} ${yOf(0).toFixed(2)} Z`

  const baselinePath = baseline
    ? `M ${baseline.solution.samples
        .map((sample) => {
          const px = PAD_L + (sample.x / baseline.L) * PLOT_W
          return `${px.toFixed(2)} ${yOf(valueOf(sample)).toFixed(2)}`
        })
        .join(' L ')}`
    : null

  const cursorValue =
    cursorValues == null ? null : kind === 'force' ? cursorValues.N : cursorValues.u
  const cursorPx = cursorX == null ? null : xToPx(cursorX, L)

  const baselineCursorValue =
    baseline != null && cursorX != null
      ? (() => {
          const target = (cursorX / L) * baseline.L
          const nearest = baseline.solution.samples.reduce((best, sample) =>
            Math.abs(sample.x - target) < Math.abs(best.x - target) ? sample : best,
          )
          return valueOf(nearest)
        })()
      : null

  const headline = isDisp
    ? `ΔL = ${fmtElongation(solution.elongation)}`
    : `N = ${fmtForce(solution.axialForce)}`
  const headlineColor = isDisp ? '#4338CA' : solution.axialForce < 0 ? '#4F46E5' : '#0369A1'

  return (
    <div className="relative border-t border-hairline">
      <div className="flex items-start justify-between gap-3 px-4 pt-3">
        <div className="flex items-center gap-2">
          <span
            className="grid h-5 w-5 place-items-center rounded text-[10px] font-semibold text-white"
            style={{ backgroundColor: cfg.stroke }}
          >
            {cfg.index}
          </span>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="text-[12.5px] font-semibold text-ink">
                {cfg.title} <span className="font-normal text-slate-400">{cfg.symbol}</span>
              </span>
              <span className="rounded bg-slate-100 px-1 py-0.5 text-[9.5px] text-slate-500">{cfg.yUnit}</span>
              <span className="rounded border border-brand/20 bg-brand/[0.05] px-1 py-0.5 text-[9.5px] font-medium text-brand">
                M2
              </span>
            </div>
            <div className="text-[10.5px] text-slate-400">
              {isDisp
                ? '固定端 u(0) = 0，自由端 u(L) = ΔL · 线性分布'
                : '全杆常值 · 受拉为正 / 受压为负'}
              {baseline && <span className="ml-1 text-slate-500">· 虚线为方案 A</span>}
            </div>
          </div>
        </div>
        <div className="shrink-0 text-right text-[10.5px] tabular-nums text-slate-500">
          <span className="font-semibold" style={{ color: headlineColor }}>
            {headline}
          </span>
          {isDisp && <span className="ml-1 text-slate-400">@ x = {fixed(L, 2)} m</span>}
        </div>
      </div>

      <svg
        viewBox={`0 0 ${VB_W} ${cfg.height}`}
        className="block w-full touch-pan-y select-none"
        onPointerMove={(event) => onCursor(pointerToDomainX(event.clientX, event.currentTarget, L))}
        onPointerLeave={() => onCursor(null)}
      >
        {GRID_FRACTIONS.map((fraction) => (
          <line
            key={fraction}
            x1={PAD_L + PLOT_W * fraction}
            y1={top}
            x2={PAD_L + PLOT_W * fraction}
            y2={bottom}
            stroke="#EEF2F7"
            strokeWidth={1}
          />
        ))}

        {ticks.map((tick) => (
          <g key={tick}>
            <line x1={PAD_L} y1={yOf(tick)} x2={PAD_L + PLOT_W} y2={yOf(tick)} stroke="#F1F5F9" strokeWidth={1} />
            <text
              x={PAD_L - 8}
              y={yOf(tick)}
              fontSize={9.5}
              fill="#94A3B8"
              textAnchor="end"
              dominantBaseline="middle"
              className="tabular-nums"
            >
              {tickText(tick)}
            </text>
          </g>
        ))}

        <line
          x1={PAD_L}
          y1={yOf(0)}
          x2={PAD_L + PLOT_W}
          y2={yOf(0)}
          stroke="#CBD5E1"
          strokeWidth={1}
          strokeDasharray="4 3"
        />

        {baselinePath && (
          <path
            d={baselinePath}
            fill="none"
            stroke="#64748B"
            strokeWidth={1.6}
            strokeDasharray="5 4"
            strokeOpacity={0.55}
            strokeLinejoin="round"
          />
        )}

        <path d={areaPath} fill={cfg.stroke} fillOpacity={0.1} stroke="none" />
        <path d={linePath} fill="none" stroke={cfg.stroke} strokeWidth={2} strokeLinejoin="round" />

        {isDisp && (
          <g>
            <circle cx={xToPx(L, L)} cy={yOf(solution.elongation)} r={4} fill={cfg.stroke} stroke="#fff" strokeWidth={1.5} />
            <text
              x={Math.min(Math.max(xToPx(L, L) - 6, PAD_L + 60), PAD_L + PLOT_W - 6)}
              y={yOf(solution.elongation) + (solution.elongation >= 0 ? 16 : -8)}
              fontSize={10}
              fill="#4338CA"
              textAnchor="end"
              fontWeight={600}
              className="tabular-nums"
            >
              u(L) = {fmtElongation(solution.elongation)}
            </text>
          </g>
        )}

        {isDisp && (
          <g>
            {[0, 0.25, 0.5, 0.75, 1].map((fraction) => (
              <text
                key={fraction}
                x={PAD_L + PLOT_W * fraction}
                y={bottom + 14}
                fontSize={9.5}
                fill="#94A3B8"
                textAnchor={fraction === 0 ? 'start' : fraction === 1 ? 'end' : 'middle'}
                className="tabular-nums"
              >
                {fixed(L * fraction, 2)}
              </text>
            ))}
            <text x={PAD_L + PLOT_W + 2} y={bottom + 14} fontSize={9} fill="#CBD5E1">
              m
            </text>
          </g>
        )}

        {cursorPx != null && (
          <g>
            <line x1={cursorPx} y1={0} x2={cursorPx} y2={cfg.height} stroke="#64748B" strokeWidth={1} strokeDasharray="4 4" />
            {cursorValue != null && (
              <circle cx={cursorPx} cy={yOf(cursorValue)} r={3.2} fill="#fff" stroke={cfg.stroke} strokeWidth={1.8} />
            )}
            {baselineCursorValue != null && Number.isFinite(baselineCursorValue) && (
              <circle
                cx={cursorPx}
                cy={yOf(baselineCursorValue)}
                r={2.6}
                fill="#fff"
                stroke="#94A3B8"
                strokeWidth={1.4}
                strokeDasharray="2 1.6"
              />
            )}
            <circle cx={cursorPx} cy={cfg.height - 3} r={2} fill="#64748B" />
          </g>
        )}
      </svg>
    </div>
  )
}
