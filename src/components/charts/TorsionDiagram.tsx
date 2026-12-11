import type { PointerEvent as ReactPointerEvent } from 'react'
import type { TorsionInput, TorsionSolution } from '../../types/torsion'
import { fixed, fmtAmplify, fmtTorque } from '../../lib/format'
import { clamp } from '../../lib/num'
import { VB_W } from './geometry'

const H = 300
/** 主轴视图在画布内的水平范围（右侧留给横截面） */
const SX0 = 64
const SX1 = 446
const CY = 142
const SHAFT_R = 30
const CROSS_CX = 612
const CROSS_CY = 150
const CROSS_R = 64

const INK = '#1E293B'
const SHAFT = '#334155'
const TEAL = '#0F766E'
const MUTED = '#64748B'
const STRESS = '#0284C7'

interface TorsionDiagramProps {
  input: TorsionInput
  solution: TorsionSolution
  cursorX: number | null
  onCursor: (x: number | null) => void
}

/** 视觉放大倍数：把实际扭转角映射到可视旋转角（与轴向示意图一致的放大标注逻辑） */
function visualGain(twist: number): number {
  if (!(Math.abs(twist) > 1e-12)) return 0
  return Math.min(1 / Math.abs(twist), 1e7)
}

export default function TorsionDiagram({ input, solution, cursorX, onCursor }: TorsionDiagramProps) {
  const { L, T } = input
  const gain = visualGain(solution.twistAngle)
  const swing = Math.min(Math.abs(solution.twistAngle) * gain, 1.2)
  const direction = T >= 0 ? 1 : -1

  const shaftPx = (x: number): number => SX0 + (x / L) * (SX1 - SX0)
  const cursorPx = cursorX == null ? null : shaftPx(cursorX)

  const handleMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect()
    if (!(rect.width > 0)) return
    const px = ((event.clientX - rect.left) / rect.width) * VB_W
    onCursor(clamp(((px - SX0) / (SX1 - SX0)) * L, 0, L))
  }

  // 扭转后的纵向母线（侧视投影）：y = CY − R·cos(φ_vis · x/L)
  const helix = Array.from({ length: 65 }, (_, index) => {
    const t = index / 64
    const x = SX0 + t * (SX1 - SX0)
    const y = CY - SHAFT_R * Math.cos(swing * t)
    return `${x.toFixed(2)} ${y.toFixed(2)}`
  }).join(' L ')

  const arcRx = 24
  const arcRy = SHAFT_R + 22
  const startAngle = -Math.PI / 2.5
  const endAngle = Math.PI / 2.5
  const arcStart = {
    x: SX1 + arcRx * Math.cos(startAngle),
    y: CY + arcRy * Math.sin(startAngle),
  }
  const arcEnd = {
    x: SX1 + arcRx * Math.cos(endAngle),
    y: CY + arcRy * Math.sin(endAngle),
  }
  const arcSweep = direction >= 0 ? 1 : 0
  const arrowAt = direction >= 0 ? arcEnd : arcStart
  const arrowAngle = direction >= 0 ? endAngle + Math.PI / 2 : startAngle - Math.PI / 2
  const head = {
    x1: arrowAt.x - 7 * Math.cos(arrowAngle - Math.PI / 6),
    y1: arrowAt.y - 7 * Math.sin(arrowAngle - Math.PI / 6),
    x2: arrowAt.x - 7 * Math.cos(arrowAngle + Math.PI / 6),
    y2: arrowAt.y - 7 * Math.sin(arrowAngle + Math.PI / 6),
  }

  const stations = [0.2, 0.4, 0.6, 0.8, 1]

  return (
    <div className="relative">
      <div className="flex items-start justify-between gap-3 px-4 pt-3">
        <div className="flex items-center gap-2">
          <span className="grid h-5 w-5 place-items-center rounded bg-slate-800 text-[10px] font-semibold text-white">
            ①
          </span>
          <div>
            <div className="text-[12.5px] font-semibold text-ink">实心圆轴扭转变形与横截面切应力</div>
            <div className="text-[10.5px] text-slate-400">
              左端固定 · 浅灰虚线为初始纵向母线 · 实线为扭转后螺旋线 · 右侧为横截面切应力分布
            </div>
          </div>
        </div>
        <div className="shrink-0 text-right text-[10.5px] tabular-nums text-slate-500">
          <div>
            <span className="text-slate-400">视觉放大 </span>
            <span className="font-semibold text-ink">{gain > 0 ? fmtAmplify(gain) : '×—'}</span>
            <span className="mx-1 text-slate-300">|</span>
            <span className="text-slate-400">实际扭转角 </span>
            <span className="font-semibold" style={{ color: TEAL }}>
              {solution.twistAngleDeg >= 0 ? '+' : '−'}
              {fixed(Math.abs(solution.twistAngleDeg), 2)}°
            </span>
          </div>
          <div className="text-[9.5px] text-slate-400">示意图已放大，不得当作真实比例</div>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${VB_W} ${H}`}
        className="block w-full touch-pan-y select-none"
        onPointerMove={handleMove}
        onPointerLeave={() => onCursor(null)}
      >
        {[0.25, 0.5, 0.75].map((fraction) => (
          <line
            key={fraction}
            x1={SX0 + (SX1 - SX0) * fraction}
            y1={26}
            x2={SX0 + (SX1 - SX0) * fraction}
            y2={CY + SHAFT_R + 74}
            stroke="#EEF2F7"
            strokeWidth={1}
          />
        ))}

        {/* 轴身 */}
        <rect
          x={SX0}
          y={CY - SHAFT_R}
          width={SX1 - SX0}
          height={SHAFT_R * 2}
          rx={2}
          fill={SHAFT}
          fillOpacity={0.9}
        />

        {/* 初始纵向母线（浅灰虚线） */}
        <line
          x1={SX0}
          y1={CY - SHAFT_R}
          x2={SX1}
          y2={CY - SHAFT_R}
          stroke="#CBD5E1"
          strokeWidth={1.4}
          strokeDasharray="6 4"
        />

        {/* 扭转后螺旋线 */}
        <path d={`M ${helix}`} fill="none" stroke="#5EEAD4" strokeWidth={2.2} strokeLinejoin="round" />

        {/* 左端固定端斜线阴影 */}
        <g>
          <line x1={SX0} y1={CY - SHAFT_R - 26} x2={SX0} y2={CY + SHAFT_R + 26} stroke={INK} strokeWidth={2} />
          {Array.from({ length: 7 }, (_, index) => {
            const y = CY - SHAFT_R - 22 + index * ((SHAFT_R * 2 + 44) / 6)
            return (
              <line key={index} x1={SX0} y1={y} x2={SX0 - 13} y2={y + 9} stroke={INK} strokeWidth={1.2} />
            )
          })}
          <text x={SX0} y={CY + SHAFT_R + 52} fontSize={10} fill={MUTED} textAnchor="middle">
            固定端
          </text>
        </g>

        {/* 右端扭矩弧形箭头 */}
        <path
          d={`M ${arcStart.x.toFixed(2)} ${arcStart.y.toFixed(2)} A ${arcRx} ${arcRy} 0 0 ${arcSweep} ${arcEnd.x.toFixed(2)} ${arcEnd.y.toFixed(2)}`}
          fill="none"
          stroke={TEAL}
          strokeWidth={2.2}
          strokeLinecap="round"
        />
        <polygon
          points={`${arrowAt.x},${arrowAt.y} ${head.x1},${head.y1} ${head.x2},${head.y2}`}
          fill={TEAL}
        />
        <text
          x={SX1 + 6}
          y={CY - arcRy - 12}
          fontSize={10.5}
          fill={TEAL}
          fontWeight={600}
          textAnchor="end"
          className="tabular-nums"
        >
          T = {fmtTorque(T)}
        </text>

        {/* 轴长标注 */}
        <g>
          <line x1={SX0} y1={CY + SHAFT_R + 46} x2={SX1} y2={CY + SHAFT_R + 46} stroke="#94A3B8" strokeWidth={1} />
          <line x1={SX0} y1={CY + SHAFT_R + 42} x2={SX0} y2={CY + SHAFT_R + 50} stroke="#94A3B8" strokeWidth={1} />
          <line x1={SX1} y1={CY + SHAFT_R + 42} x2={SX1} y2={CY + SHAFT_R + 50} stroke="#94A3B8" strokeWidth={1} />
          <text
            x={(SX0 + SX1) / 2}
            y={CY + SHAFT_R + 64}
            fontSize={10.5}
            fill={MUTED}
            textAnchor="middle"
            className="tabular-nums"
          >
            L = {fixed(L, 3)} m
          </text>
        </g>

        {/* 横截面切应力分布 */}
        <g>
          <circle cx={CROSS_CX} cy={CROSS_CY} r={CROSS_R} fill="#F0F9FF" stroke={STRESS} strokeWidth={1.6} />
          <line
            x1={CROSS_CX}
            y1={CROSS_CY - CROSS_R}
            x2={CROSS_CX}
            y2={CROSS_CY}
            stroke="#BFDBFE"
            strokeWidth={1}
            strokeDasharray="4 3"
          />
          <circle cx={CROSS_CX} cy={CROSS_CY} r={2} fill={STRESS} />

          {stations.map((rho) => {
            const y = CROSS_CY - rho * CROSS_R
            const length = 10 + 42 * rho
            const x2 = CROSS_CX + direction * length
            return (
              <g key={rho}>
                <line
                  x1={CROSS_CX}
                  y1={y}
                  x2={x2}
                  y2={y}
                  stroke={STRESS}
                  strokeWidth={1.4 + rho}
                  strokeOpacity={0.35 + 0.65 * rho}
                />
                <polygon
                  points={`${x2},${y} ${x2 - direction * 6},${y - 4} ${x2 - direction * 6},${y + 4}`}
                  fill={STRESS}
                  fillOpacity={0.35 + 0.65 * rho}
                />
              </g>
            )
          })}

          <text x={CROSS_CX} y={CROSS_CY + 13} fontSize={9.5} fill={MUTED} textAnchor="middle">
            τ = 0
          </text>
          <text
            x={CROSS_CX + direction * (14 + 42)}
            y={CROSS_CY - CROSS_R - 8}
            fontSize={10}
            fill={STRESS}
            fontWeight={600}
            textAnchor="middle"
            className="tabular-nums"
          >
            τ_max
          </text>
          <text
            x={CROSS_CX}
            y={CROSS_CY + CROSS_R + 20}
            fontSize={9.5}
            fill={MUTED}
            textAnchor="middle"
            className="tabular-nums"
          >
            横截面 · τ(ρ) 沿半径线性增大
          </text>
        </g>

        {/* 联动标尺 */}
        {cursorPx != null && (
          <line
            x1={cursorPx}
            y1={24}
            x2={cursorPx}
            y2={CY + SHAFT_R + 70}
            stroke="#64748B"
            strokeWidth={1}
            strokeDasharray="4 4"
          />
        )}
      </svg>
    </div>
  )
}
