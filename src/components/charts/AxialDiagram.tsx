import type { PointerEvent as ReactPointerEvent } from 'react'
import type { AxialInput, AxialSolution } from '../../types/axial'
import { fixed, fmtAmplify, fmtForce } from '../../lib/format'
import { GRID_FRACTIONS, PAD_L, PLOT_W, VB_W, pointerToDomainX, xToPx } from './geometry'

const H = 236
const BAR_Y = 96
const BAR_H = 18
const INK = '#1E293B'
const GRAPHITE = '#334155'
const TENSION = '#F4694B'
const COMPRESSION = '#4F46E5'
const MUTED = '#64748B'

interface AxialDiagramProps {
  input: AxialInput
  solution: AxialSolution
  cursorX: number | null
  onCursor: (x: number | null) => void
}

/** 视觉放大倍数：竖向可视位移 ÷ 真实变形（与横轴几何比例换算） */
function visualGain(elongation: number, L: number): number {
  const ratio = Math.abs(elongation) / L
  if (!(ratio > 1e-12)) return 0
  return Math.min(18 / (ratio * PLOT_W), 1e7)
}

export default function AxialDiagram({ input, solution, cursorX, onCursor }: AxialDiagramProps) {
  const L = input.L
  const tension = solution.elongation >= 0
  const color = tension ? TENSION : COMPRESSION
  const gain = visualGain(solution.elongation, L)
  // 统一取正幅值，再按拉压决定方向
  const magnitudePx = gain > 0 ? (Math.abs(solution.elongation) / L) * PLOT_W * gain : 0
  const deformedRight = PAD_L + PLOT_W + (tension ? magnitudePx : -magnitudePx)
  const cursorPx = cursorX == null ? null : xToPx(cursorX, L)

  const handleMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    onCursor(pointerToDomainX(event.clientX, event.currentTarget, L))
  }

  const arrowY = BAR_Y - 13
  const arrowStart = tension ? deformedRight - 24 : deformedRight + 24
  const arrowHead = tension
    ? `${deformedRight},${arrowY} ${deformedRight - 9},${arrowY - 5} ${deformedRight - 9},${arrowY + 5}`
    : `${deformedRight},${arrowY} ${deformedRight + 9},${arrowY - 5} ${deformedRight + 9},${arrowY + 5}`

  return (
    <div className="relative">
      <div className="flex items-start justify-between gap-3 px-4 pt-3">
        <div className="flex items-center gap-2">
          <span className="grid h-5 w-5 place-items-center rounded bg-slate-800 text-[10px] font-semibold text-white">
            ①
          </span>
          <div>
            <div className="text-[12.5px] font-semibold text-ink">等截面直杆拉压变形示意</div>
            <div className="text-[10.5px] text-slate-400">左端固定 · 虚线为变形前原长 · 实线为变形后长度</div>
          </div>
        </div>
        <div className="shrink-0 text-right text-[10.5px] tabular-nums text-slate-500">
          <div>
            <span className="text-slate-400">视觉放大 </span>
            <span className="font-semibold text-ink">{gain > 0 ? fmtAmplify(gain) : '×—'}</span>
            <span className="mx-1 text-slate-300">|</span>
            <span className="text-slate-400">实际变形 </span>
            <span className="font-semibold" style={{ color }}>
              {solution.elongation >= 0 ? '+' : '−'}
              {fixed(Math.abs(solution.elongation) * 1e3, 3)} mm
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
        {GRID_FRACTIONS.map((fraction) => (
          <line
            key={fraction}
            x1={PAD_L + PLOT_W * fraction}
            y1={22}
            x2={PAD_L + PLOT_W * fraction}
            y2={BAR_Y + BAR_H + 66}
            stroke="#EEF2F7"
            strokeWidth={1}
          />
        ))}

        {/* 变形前原长（虚线框） */}
        <rect
          x={PAD_L}
          y={BAR_Y}
          width={PLOT_W}
          height={BAR_H}
          fill="none"
          stroke="#CBD5E1"
          strokeWidth={1.3}
          strokeDasharray="5 4"
        />

        {/* 变形后杆件（实线填色） */}
        <rect
          x={PAD_L}
          y={BAR_Y}
          width={Math.max(1, deformedRight - PAD_L)}
          height={BAR_H}
          rx={1.5}
          fill={GRAPHITE}
        />

        {/* 右端变形方向箭头（保持在视口内） */}
        {gain > 0 && (
          <g>
            <line
              x1={arrowStart}
              y1={arrowY}
              x2={deformedRight}
              y2={arrowY}
              stroke={color}
              strokeWidth={2.2}
              strokeLinecap="round"
            />
            <line x1={deformedRight} y1={arrowY} x2={deformedRight} y2={BAR_Y} stroke={color} strokeWidth={1.2} />
            <polygon points={arrowHead} fill={color} />
          </g>
        )}
        <text
          x={PAD_L + 8}
          y={arrowY - 5}
          fontSize={10.5}
          fill={color}
          fontWeight={600}
          className="tabular-nums"
        >
          F {fmtForce(input.F)}
        </text>

        {/* 左端固定支座斜线阴影 */}
        <g>
          <line x1={PAD_L} y1={BAR_Y - 26} x2={PAD_L} y2={BAR_Y + BAR_H + 26} stroke={INK} strokeWidth={2} />
          {Array.from({ length: 7 }, (_, index) => {
            const y = BAR_Y - 22 + index * 11
            return (
              <line
                key={index}
                x1={PAD_L}
                y1={y}
                x2={PAD_L - 13}
                y2={y + 9}
                stroke={INK}
                strokeWidth={1.2}
              />
            )
          })}
          <text x={PAD_L} y={BAR_Y + BAR_H + 52} fontSize={10} fill={MUTED} textAnchor="middle">
            固定端
          </text>
        </g>

        {/* 原长 / 变形后尺寸标注 */}
        <g>
          <line x1={PAD_L} y1={BAR_Y + BAR_H + 30} x2={PAD_L + PLOT_W} y2={BAR_Y + BAR_H + 30} stroke="#94A3B8" strokeWidth={1} />
          <line x1={PAD_L} y1={BAR_Y + BAR_H + 26} x2={PAD_L} y2={BAR_Y + BAR_H + 34} stroke="#94A3B8" strokeWidth={1} />
          <line
            x1={PAD_L + PLOT_W}
            y1={BAR_Y + BAR_H + 26}
            x2={PAD_L + PLOT_W}
            y2={BAR_Y + BAR_H + 34}
            stroke="#94A3B8"
            strokeWidth={1}
          />
          <text
            x={PAD_L + PLOT_W / 2}
            y={BAR_Y + BAR_H + 44}
            fontSize={10.5}
            fill={MUTED}
            textAnchor="middle"
            className="tabular-nums"
          >
            原长 L = {fixed(L, 3)} m
          </text>
        </g>

        {/* 联动标尺 */}
        {cursorPx != null && (
          <line
            x1={cursorPx}
            y1={20}
            x2={cursorPx}
            y2={BAR_Y + BAR_H + 58}
            stroke="#64748B"
            strokeWidth={1}
            strokeDasharray="4 4"
          />
        )}
      </svg>
    </div>
  )
}
