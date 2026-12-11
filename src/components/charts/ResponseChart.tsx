import type { BeamSolution, SectionValues } from '../../types/beam'
import { axisLabel, fixed, fmtAmplify, fmtDeflection, fmtForce, fmtMoment } from '../../lib/format'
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

export type ResponseKind = 'shear' | 'moment' | 'deflection'

interface ResponseChartProps {
  kind: ResponseKind
  solution: BeamSolution
  L: number
  cursorX: number | null
  cursorValues: SectionValues | null
  onCursor: (x: number | null) => void
  moduleBadge?: string
  /** 方案 A 基准解（仅剪力 / 弯矩 / 挠曲线叠加） */
  baseline?: { solution: BeamSolution; L: number } | null
}

const CONFIG: Record<
  ResponseKind,
  { index: string; title: string; symbol: string; yUnit: string; height: number; padBottom: number; stroke: string }
> = {
  shear: { index: '②', title: '剪力图', symbol: 'V(x)', yUnit: 'kN', height: 162, padBottom: 14, stroke: '#0284C7' },
  moment: { index: '③', title: '弯矩图', symbol: 'M(x)', yUnit: 'kN·m', height: 162, padBottom: 14, stroke: '#D97706' },
  deflection: { index: '④', title: '挠曲线', symbol: 'δ(x)', yUnit: 'mm', height: 196, padBottom: 34, stroke: '#4F46E5' },
}

export default function ResponseChart({
  kind,
  solution,
  L,
  cursorX,
  cursorValues,
  onCursor,
  moduleBadge,
  baseline,
}: ResponseChartProps) {
  const cfg = CONFIG[kind]
  const isDeflection = kind === 'deflection'
  const top = 14
  const bottom = cfg.height - cfg.padBottom
  const plotH = bottom - top

  const valueOf = (sample: BeamSolution['samples'][number]): number =>
    kind === 'shear' ? sample.V : kind === 'moment' ? sample.M : sample.delta

  const values = solution.samples.map(valueOf)
  const baselineValues = baseline ? baseline.solution.samples.map(valueOf) : []
  const rawMax = Math.max(...values, ...baselineValues)
  const rawMin = Math.min(...values, ...baselineValues)
  const deflectionMax = Math.max(rawMax, 0)
  const visualMax = deflectionMax > 0 ? deflectionMax * 1.22 : 1

  const domain: [number, number] = isDeflection ? [0, visualMax] : includeZero(rawMin, rawMax)
  const yOf = (value: number): number =>
    isDeflection
      ? top + (value / visualMax) * plotH
      : top + ((domain[1] - value) / (domain[1] - domain[0])) * plotH

  const ticks = isDeflection ? dataTicks(0, deflectionMax) : dataTicks(rawMin, rawMax)
  const tickText = (value: number) => (isDeflection ? fixed(value * 1e3, 1) : axisLabel(value))

  // 视觉放大倍数 = 竖向像素/米 ÷ 横向像素/米（几何夸张比例）
  const gain = plotH / visualMax / (PLOT_W / L)

  const points = solution.samples.map((sample) => {
    return `${xToPx(sample.x, L).toFixed(2)} ${yOf(valueOf(sample)).toFixed(2)}`
  })
  const linePath = `M ${points.join(' L ')}`
  const baseY = isDeflection ? top : yOf(0)
  const areaPath = `${linePath} L ${xToPx(L, L).toFixed(2)} ${baseY.toFixed(2)} L ${xToPx(0, L).toFixed(2)} ${baseY.toFixed(2)} Z`

  // 方案 A：按归一化跨长叠加，允许 L 不同（横向均铺满同一比例尺）
  const baselinePath =
    baseline != null
      ? `M ${baseline.solution.samples
          .map((sample) => {
            const px = PAD_L + (sample.x / baseline.L) * PLOT_W
            return `${px.toFixed(2)} ${yOf(valueOf(sample)).toFixed(2)}`
          })
          .join(' L ')}`
      : null

  const jump = solution.shearJump
  const jumpX = jump ? xToPx(jump.x, L) : 0
  const jumpAnchor = jump && jump.x > L * 0.62 ? 'end' : 'start'
  const jumpOffset = jumpAnchor === 'end' ? -8 : 8

  const maxMomentX = xToPx(solution.momentMax.x, L)
  const maxMomentY = yOf(solution.momentMax.value)
  const maxDeflX = xToPx(solution.deflectionMax.x, L)
  const maxDeflY = yOf(solution.deflectionMax.value)
  const loadX = solution.shearJump ? xToPx(solution.shearJump.x, L) : null

  const cursorValue =
    cursorValues == null
      ? null
      : kind === 'shear'
        ? cursorValues.V
        : kind === 'moment'
          ? cursorValues.M
          : cursorValues.delta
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

  const subtitle =
    kind === 'shear'
      ? '阶跃截面保留左右极限，按线性段连接'
      : kind === 'moment'
        ? '极值点高亮 · 与剪力图共用 X 轴'
        : '向下为正 · 自动视觉放大（非真实比例）'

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
              {moduleBadge && (
                <span className="rounded border border-brand/20 bg-brand/[0.05] px-1 py-0.5 text-[9.5px] font-medium text-brand">
                  {moduleBadge}
                </span>
              )}
            </div>
            <div className="text-[10.5px] text-slate-400">
              {subtitle}
              {baseline && <span className="ml-1 text-slate-500">· 虚线为方案 A</span>}
            </div>
          </div>
        </div>

        <div className="shrink-0 text-right text-[10.5px] tabular-nums text-slate-500">
          {kind === 'shear' && (
            <>
              <span className="text-slate-400">|V|max </span>
              <span className="font-semibold text-ink">{fmtForce(Math.max(Math.abs(rawMin), Math.abs(rawMax)))}</span>
            </>
          )}
          {kind === 'moment' && (
            <>
              <span className="text-slate-400">M_max </span>
              <span className="font-semibold text-ink">{fmtMoment(solution.momentMax.value)}</span>
              <span className="text-slate-400"> @ x = {fixed(solution.momentMax.x, 3)} m</span>
            </>
          )}
          {isDeflection && (
            <>
              <span className="text-slate-400">视觉放大 </span>
              <span className="font-semibold text-ink">{fmtAmplify(gain)}</span>
              <span className="mx-1 text-slate-300">|</span>
              <span className="text-slate-400">实际最大挠度 </span>
              <span className="font-semibold text-ink">{fmtDeflection(deflectionMax)}</span>
            </>
          )}
        </div>
      </div>

      <svg
        viewBox={`0 0 ${VB_W} ${cfg.height}`}
        className="block w-full touch-pan-y select-none"
        onPointerMove={(event) => onCursor(pointerToDomainX(event.clientX, event.currentTarget, L))}
        onPointerLeave={() => onCursor(null)}
      >
        {/* 网格 */}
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

        {/* 纵轴刻度 */}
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

        {/* 零线 */}
        {!isDeflection && (
          <line
            x1={PAD_L}
            y1={yOf(0)}
            x2={PAD_L + PLOT_W}
            y2={yOf(0)}
            stroke="#CBD5E1"
            strokeWidth={1}
            strokeDasharray="4 3"
          />
        )}

        {/* 方案 A 叠加曲线（半透明虚线） */}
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

        {/* 曲线与填充 */}
        <path d={areaPath} fill={cfg.stroke} fillOpacity={0.1} stroke="none" />
        <path d={linePath} fill="none" stroke={cfg.stroke} strokeWidth={2} strokeLinejoin="round" />

        {/* 极值 / 阶跃标注 */}
        {kind === 'shear' && jump && (
          <g>
            <circle cx={jumpX} cy={yOf(jump.left)} r={3.8} fill="#fff" stroke={cfg.stroke} strokeWidth={2} />
            <circle cx={jumpX} cy={yOf(jump.right)} r={3.8} fill={cfg.stroke} />
            <text
              x={jumpX + jumpOffset}
              y={yOf(jump.left) - 9}
              fontSize={9.5}
              fill="#0369A1"
              textAnchor={jumpAnchor}
              className="tabular-nums"
            >
              V(a⁻) {fmtForce(jump.left)}
            </text>
            <text
              x={jumpX + jumpOffset}
              y={yOf(jump.right) + 14}
              fontSize={9.5}
              fill="#0369A1"
              textAnchor={jumpAnchor}
              className="tabular-nums"
            >
              V(a⁺) {fmtForce(jump.right)}
            </text>
            <text
              x={jumpX + jumpOffset}
              y={(yOf(jump.left) + yOf(jump.right)) / 2 + 3}
              fontSize={9}
              fill="#94A3B8"
              textAnchor={jumpAnchor}
              className="tabular-nums"
            >
              ΔV = {fmtForce(jump.right - jump.left)}
            </text>
          </g>
        )}

        {kind === 'moment' && (
          <g>
            <line x1={maxMomentX} y1={maxMomentY} x2={maxMomentX} y2={yOf(0)} stroke={cfg.stroke} strokeWidth={1} strokeDasharray="3 3" />
            <circle cx={maxMomentX} cy={maxMomentY} r={4} fill={cfg.stroke} stroke="#fff" strokeWidth={1.5} />
            <text
              x={Math.min(Math.max(maxMomentX, PAD_L + 46), PAD_L + PLOT_W - 46)}
              y={maxMomentY - 9}
              fontSize={10}
              fill="#B45309"
              textAnchor="middle"
              fontWeight={600}
              className="tabular-nums"
            >
              M_max {fmtMoment(solution.momentMax.value)}
            </text>
          </g>
        )}

        {isDeflection && (
          <g>
            {loadX != null && (
              <>
                <line x1={loadX} y1={top} x2={loadX} y2={bottom} stroke="#F59E0B" strokeWidth={1} strokeDasharray="3 3" />
                <text
                  x={loadX + (loadX > PAD_L + PLOT_W * 0.7 ? -5 : 5)}
                  y={top + 10}
                  fontSize={9}
                  fill="#B45309"
                  textAnchor={loadX > PAD_L + PLOT_W * 0.7 ? 'end' : 'start'}
                  className="tabular-nums"
                >
                  荷载 x = {fixed(solution.shearJump!.x, 3)} m
                </text>
              </>
            )}
            <line x1={maxDeflX} y1={top} x2={maxDeflX} y2={maxDeflY} stroke={cfg.stroke} strokeWidth={1} strokeDasharray="4 3" />
            <circle cx={maxDeflX} cy={maxDeflY} r={4} fill={cfg.stroke} stroke="#fff" strokeWidth={1.5} />
            <text
              x={Math.min(Math.max(maxDeflX, PAD_L + 54), PAD_L + PLOT_W - 54)}
              y={maxDeflY + 15}
              fontSize={10}
              fill="#4338CA"
              textAnchor="middle"
              fontWeight={600}
              className="tabular-nums"
            >
              δ_max @ x = {fixed(solution.deflectionMax.x, 3)} m
            </text>
          </g>
        )}

        {/* 横轴（仅挠曲线） */}
        {isDeflection && (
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

        {/* 联动标尺 */}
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
