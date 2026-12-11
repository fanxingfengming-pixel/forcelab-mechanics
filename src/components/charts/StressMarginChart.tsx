import type { StressSolution } from '../../types/stress'
import { fixed } from '../../lib/format'

const VB_W = 760
const VB_H = 218
const PAD_L = 96
const PAD_R = 30
const TOP = 52
const BOTTOM = 178
const ROW_H = (BOTTOM - TOP) / 2

const BAR_TOP = '#38BDF8'
const BAR_BOT = '#FB7185'
const EXCEED = '#EA580C'
const LIMIT = '#E11D48'
const BASELINE = '#64748B'
const MUTED = '#94A3B8'

export interface StressMarginChartProps {
  /** 教学参考许用应力 [σ] (Pa) */
  sigmaAllow: number
  solution: StressSolution
  /** 方案 A 基准解；当前工况始终标为方案 B */
  baseline?: StressSolution | null
}

interface Row {
  label: string
  value: number
  color: string
  pick: (solution: StressSolution) => number
}

export default function StressMarginChart({ sigmaAllow, solution, baseline }: StressMarginChartProps) {
  const rows: readonly Row[] = [
    { label: '|σ_top| 上缘绝对值', value: Math.abs(solution.sigmaTop), color: BAR_TOP, pick: (s) => Math.abs(s.sigmaTop) },
    { label: '|σ_bot| 下缘绝对值', value: Math.abs(solution.sigmaBot), color: BAR_BOT, pick: (s) => Math.abs(s.sigmaBot) },
  ]

  const limitValue = sigmaAllow / 1e6
  const xMax = Math.max(
    limitValue,
    rows[0].value,
    rows[1].value,
    baseline ? Math.abs(baseline.sigmaTop) : 0,
    baseline ? Math.abs(baseline.sigmaBot) : 0,
    1,
  ) * 1.08
  const xOf = (stressMpa: number): number => PAD_L + (stressMpa / xMax) * (VB_W - PAD_L - PAD_R)
  const limitX = xOf(limitValue)

  const yTicks = Array.from({ length: 5 }, (_, index) => (xMax * index) / 4)
  const exceeded = solution.strengthState === 'exceeded'

  return (
    <div className="relative border-t border-hairline">
      <div className="flex items-start justify-between gap-3 px-4 pt-3">
        <div className="flex items-center gap-2">
          <span
            className="grid h-5 w-5 place-items-center rounded text-[10px] font-semibold text-white"
            style={{ backgroundColor: LIMIT }}
          >
            ②
          </span>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="text-[12.5px] font-semibold text-ink">教学参考强度裕度对比</span>
              <span className="rounded bg-slate-100 px-1 py-0.5 text-[9.5px] text-slate-500">|σ| vs [σ]</span>
              <span className="rounded border border-brand/20 bg-brand/[0.05] px-1 py-0.5 text-[9.5px] font-medium text-brand">
                M5
              </span>
            </div>
            <div className="text-[10.5px] text-slate-400">
              [σ] 警戒线为教学参考许用应力，不构成工程规范验算或合格证
            </div>
          </div>
        </div>
        <div className="shrink-0 text-right text-[10.5px] tabular-nums text-slate-500">
          <div className="font-semibold text-ink">
            利用率 η = {fixed(solution.utilization * 100, 2)} %
          </div>
          <div className={exceeded ? 'font-medium text-orange-600' : 'text-emerald-600'}>
            {exceeded ? '超过教学参考许用应力（η > 1.0）' : '低于教学参考许用应力（η ≤ 1.0）'}
          </div>
          {baseline && <div className="text-[9.5px] text-slate-400">灰色空心条为方案 A</div>}
        </div>
      </div>

      <svg viewBox={`0 0 ${VB_W} ${VB_H}`} className="block w-full select-none" role="img" aria-label="强度裕度条形对比图">
        {yTicks.map((tick) => {
          const x = xOf(tick)
          return (
            <g key={tick}>
              <line x1={x} y1={TOP} x2={x} y2={BOTTOM} stroke="#F1F5F9" strokeWidth={1} />
              <text x={x} y={BOTTOM + 16} fontSize={9.5} fill={MUTED} textAnchor="middle" className="tabular-nums">
                {fixed(tick, tick >= 100 ? 0 : 1)}
              </text>
            </g>
          )
        })}
        <line x1={PAD_L} y1={TOP} x2={PAD_L} y2={BOTTOM} stroke={MUTED} strokeWidth={1.2} />
        <text x={18} y={TOP - 12} fontSize={10} fill="#64748B">|σ| / MPa</text>
        <text x={VB_W - PAD_R} y={BOTTOM + 34} fontSize={10} fill="#64748B" textAnchor="end">
          截面边缘正应力绝对值
        </text>

        {/* [σ] 警戒线 */}
        <line x1={limitX} y1={TOP - 6} x2={limitX} y2={BOTTOM + 4} stroke={LIMIT} strokeWidth={1.6} strokeDasharray="6 4" />
        <text
          x={limitX}
          y={TOP - 12}
          fontSize={9.5}
          fill={LIMIT}
          textAnchor="middle"
          fontWeight={600}
          className="tabular-nums"
        >
          [σ] = {fixed(limitValue, 1)} MPa
        </text>

        {rows.map((row, index) => {
          const yCenter = TOP + ROW_H * index + ROW_H / 2
          const barH = 26
          const w = Math.max(0, xOf(row.value) - PAD_L)
          const baseW = baseline ? Math.max(0, xOf(row.pick(baseline)) - PAD_L) : 0
          const isExceed = row.value > limitValue
          return (
            <g key={row.label} className="tabular-nums">
              <text x={PAD_L - 10} y={yCenter - 4} fontSize={10} fill="#475569" textAnchor="end" fontWeight={600}>
                {index === 0 ? '|σ_top|' : '|σ_bot|'}
              </text>
              <text x={PAD_L - 10} y={yCenter + 10} fontSize={8.5} fill={MUTED} textAnchor="end">
                {index === 0 ? '上缘' : '下缘'}
              </text>
              {baseline && (
                <rect
                  x={PAD_L}
                  y={yCenter - barH / 2 - 6}
                  width={baseW}
                  height={barH}
                  fill="#fff"
                  stroke={BASELINE}
                  strokeWidth={1.2}
                  strokeDasharray="3 2"
                  rx={2}
                />
              )}
              <rect
                x={PAD_L}
                y={yCenter - barH / 2}
                width={w}
                height={barH}
                fill={isExceed ? EXCEED : row.color}
                fillOpacity={isExceed ? 0.85 : 0.75}
                rx={2}
              />
              <text
                x={PAD_L + w + 6}
                y={yCenter + 4}
                fontSize={10}
                fill={isExceed ? EXCEED : '#475569'}
                fontWeight={600}
              >
                {fixed(row.value, 2)} MPa
              </text>
            </g>
          )
        })}
      </svg>
    </div>
  )
}
