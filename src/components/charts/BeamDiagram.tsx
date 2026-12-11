import { useRef } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import type { BeamInput, BeamSolution } from '../../types/beam'
import { fmtForce, fmtLength } from '../../lib/format'
import { clamp } from '../../lib/num'
import { GRID_FRACTIONS, PAD_L, PLOT_W, VB_W, pointerToDomainX, xToPx } from './geometry'

const H = 218
const BEAM_Y = 104
const BEAM_H = 9
const DIM_Y = 184
const INK = '#1E293B'
const REACTION = '#1B365D'
const LOAD = '#DC2626'
const DIM = '#94A3B8'
const MUTED = '#64748B'

interface BeamDiagramProps {
  input: BeamInput
  solution: BeamSolution
  onCursor: (x: number | null) => void
  onMoveLoad: (x: number) => void
}

/** 竖直箭头：arrow="up" 时箭头指向 toY（toY < fromY） */
function VerticalArrow({
  x,
  fromY,
  toY,
  color,
  width = 2,
}: {
  x: number
  fromY: number
  toY: number
  color: string
  width?: number
}) {
  const up = toY < fromY
  const lineEnd = up ? toY + 7 : toY - 7
  const head = up
    ? `${x},${toY} ${x - 4.2},${toY + 8.5} ${x + 4.2},${toY + 8.5}`
    : `${x},${toY} ${x - 4.2},${toY - 8.5} ${x + 4.2},${toY - 8.5}`
  return (
    <g>
      <line x1={x} y1={fromY} x2={x} y2={lineEnd} stroke={color} strokeWidth={width} strokeLinecap="round" />
      <polygon points={head} fill={color} />
    </g>
  )
}

export default function BeamDiagram({ input, solution, onCursor, onMoveLoad }: BeamDiagramProps) {
  const dragging = useRef(false)
  const L = input.L
  const isPoint = input.loadType === 'point_load'
  const xRight = PAD_L + PLOT_W
  const a = input.a ?? L / 2
  const loadX = xToPx(a, L)

  const { RA, RB } = solution.reactions
  const peak = Math.max(RA, RB, 1e-9)
  const lenOf = (reaction: number) => 12 + (reaction / peak) * 46

  const handleMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    const x = pointerToDomainX(event.clientX, event.currentTarget, L)
    if (dragging.current && isPoint) onMoveLoad(clamp(x, 0.02 * L, 0.98 * L))
    onCursor(x)
  }

  return (
    <div className="relative">
      <div className="flex items-start justify-between gap-3 px-4 pt-3">
        <div className="flex items-center gap-2">
          <span className="grid h-5 w-5 place-items-center rounded bg-slate-800 text-[10px] font-semibold text-white">
            ①
          </span>
          <div>
            <div className="text-[12.5px] font-semibold text-ink">简支梁受力图</div>
            <div className="text-[10.5px] text-slate-400">
              {isPoint ? '拖动红色荷载箭头可直接改变作用位置 a' : '全跨均布荷载 · 左固定铰 / 右滚动支座'}
            </div>
          </div>
        </div>
        <div className="shrink-0 text-right text-[10.5px] tabular-nums text-slate-500">
          <span className="text-slate-400">L = </span>
          {fmtLength(L)}
        </div>
      </div>

      <svg
        viewBox={`0 0 ${VB_W} ${H}`}
        className="block w-full touch-pan-y select-none"
        onPointerMove={handleMove}
        onPointerLeave={() => {
          if (!dragging.current) onCursor(null)
        }}
      >
        {/* 共享 X 轴网格 */}
        {GRID_FRACTIONS.map((fraction) => (
          <line
            key={fraction}
            x1={PAD_L + PLOT_W * fraction}
            y1={22}
            x2={PAD_L + PLOT_W * fraction}
            y2={BEAM_Y + BEAM_H + 58}
            stroke="#EEF2F7"
            strokeWidth={1}
          />
        ))}

        {/* 反力箭头 */}
        <VerticalArrow x={PAD_L} fromY={BEAM_Y - 8} toY={BEAM_Y - 8 - lenOf(RA)} color={REACTION} />
        <text
          x={PAD_L + 6}
          y={BEAM_Y - 14 - lenOf(RA)}
          fontSize={10.5}
          fill={REACTION}
          className="tabular-nums"
          fontWeight={600}
        >
          R_A {fmtForce(RA)}
        </text>

        <VerticalArrow x={xRight} fromY={BEAM_Y - 8} toY={BEAM_Y - 8 - lenOf(RB)} color={REACTION} />
        <text
          x={xRight - 6}
          y={BEAM_Y - 14 - lenOf(RB)}
          fontSize={10.5}
          fill={REACTION}
          textAnchor="end"
          className="tabular-nums"
          fontWeight={600}
        >
          R_B {fmtForce(RB)}
        </text>

        {/* 梁体 */}
        <rect x={PAD_L} y={BEAM_Y} width={PLOT_W} height={BEAM_H} rx={1.5} fill={INK} />

        {/* 左端固定铰支座 */}
        <g>
          <polygon
            points={`${PAD_L},${BEAM_Y + BEAM_H} ${PAD_L - 12},${BEAM_Y + BEAM_H + 24} ${PAD_L + 12},${BEAM_Y + BEAM_H + 24}`}
            fill={INK}
          />
          <line
            x1={PAD_L - 20}
            y1={BEAM_Y + BEAM_H + 24}
            x2={PAD_L + 20}
            y2={BEAM_Y + BEAM_H + 24}
            stroke={INK}
            strokeWidth={1.5}
          />
          {[-16, -9, -2, 5, 12].map((offset) => (
            <line
              key={offset}
              x1={PAD_L + offset}
              y1={BEAM_Y + BEAM_H + 24}
              x2={PAD_L + offset - 4}
              y2={BEAM_Y + BEAM_H + 30}
              stroke={INK}
              strokeWidth={1}
            />
          ))}
          <text x={PAD_L} y={BEAM_Y + BEAM_H + 48} fontSize={10} fill={MUTED} textAnchor="middle">
            固定铰支座
          </text>
        </g>

        {/* 右端滚动支座 */}
        <g>
          <polygon
            points={`${xRight},${BEAM_Y + BEAM_H} ${xRight - 12},${BEAM_Y + BEAM_H + 19} ${xRight + 12},${BEAM_Y + BEAM_H + 19}`}
            fill={INK}
          />
          <circle cx={xRight - 6} cy={BEAM_Y + BEAM_H + 24} r={3.6} fill="#fff" stroke={INK} strokeWidth={1.5} />
          <circle cx={xRight + 6} cy={BEAM_Y + BEAM_H + 24} r={3.6} fill="#fff" stroke={INK} strokeWidth={1.5} />
          <line
            x1={xRight - 20}
            y1={BEAM_Y + BEAM_H + 31}
            x2={xRight + 20}
            y2={BEAM_Y + BEAM_H + 31}
            stroke={INK}
            strokeWidth={1.5}
          />
          {[-16, -9, -2, 5, 12].map((offset) => (
            <line
              key={offset}
              x1={xRight + offset}
              y1={BEAM_Y + BEAM_H + 31}
              x2={xRight + offset - 4}
              y2={BEAM_Y + BEAM_H + 37}
              stroke={INK}
              strokeWidth={1}
            />
          ))}
          <text x={xRight} y={BEAM_Y + BEAM_H + 48} fontSize={10} fill={MUTED} textAnchor="middle">
            滚动支座
          </text>
        </g>

        {/* 荷载 */}
        {isPoint ? (
          <g>
            <line x1={loadX} y1={BEAM_Y - 8} x2={loadX} y2={34} stroke={LOAD} strokeWidth={2} strokeLinecap="round" />
            <polygon points={`${loadX},${BEAM_Y - 8} ${loadX - 5},${BEAM_Y - 19} ${loadX + 5},${BEAM_Y - 19}`} fill={LOAD} />
            <line x1={loadX} y1={BEAM_Y} x2={loadX} y2={BEAM_Y - 8} stroke={LOAD} strokeWidth={2} strokeDasharray="3 2" />
            <circle cx={loadX} cy={28} r={6.5} fill="#fff" stroke={LOAD} strokeWidth={2} className="cursor-ew-resize" />
            <circle cx={loadX} cy={28} r={2} fill={LOAD} />
            <text
              x={loadX + (a <= L / 2 ? 10 : -10)}
              y={54}
              fontSize={11}
              fill={LOAD}
              fontWeight={600}
              textAnchor={a <= L / 2 ? 'start' : 'end'}
              className="tabular-nums"
            >
              P {fmtForce(input.P ?? 0)}
            </text>
            {/* 拖拽命中区（覆盖整根箭头） */}
            <rect
              x={loadX - 18}
              y={10}
              width={36}
              height={BEAM_Y - 12}
              fill="transparent"
              className="cursor-ew-resize touch-none"
              onPointerDown={(event) => {
                dragging.current = true
                event.currentTarget.setPointerCapture(event.pointerId)
                event.stopPropagation()
              }}
              onPointerUp={(event) => {
                dragging.current = false
                if (event.currentTarget.hasPointerCapture(event.pointerId)) {
                  event.currentTarget.releasePointerCapture(event.pointerId)
                }
              }}
              onPointerCancel={() => {
                dragging.current = false
              }}
            />
          </g>
        ) : (
          <g>
            <line x1={PAD_L} y1={BEAM_Y - 34} x2={xRight} y2={BEAM_Y - 34} stroke={LOAD} strokeWidth={1.6} />
            {Array.from({ length: 13 }, (_, index) => {
              const px = PAD_L + (PLOT_W * index) / 12
              return (
                <g key={index}>
                  <line x1={px} y1={BEAM_Y - 34} x2={px} y2={BEAM_Y - 12} stroke={LOAD} strokeWidth={1.4} />
                  <polygon points={`${px},${BEAM_Y - 8} ${px - 3.4},${BEAM_Y - 15} ${px + 3.4},${BEAM_Y - 15}`} fill={LOAD} />
                </g>
              )
            })}
            <text x={PAD_L + PLOT_W / 2} y={BEAM_Y - 42} fontSize={11} fill={LOAD} fontWeight={600} textAnchor="middle" className="tabular-nums">
              q {fmtForce(input.q ?? 0)}/m
            </text>
          </g>
        )}

        {/* 尺寸标注 */}
        <g>
          <line x1={PAD_L} y1={DIM_Y} x2={xRight} y2={DIM_Y} stroke={DIM} strokeWidth={1} />
          <line x1={PAD_L} y1={DIM_Y - 5} x2={PAD_L} y2={DIM_Y + 5} stroke={DIM} strokeWidth={1} />
          <line x1={xRight} y1={DIM_Y - 5} x2={xRight} y2={DIM_Y + 5} stroke={DIM} strokeWidth={1} />
          {isPoint && (
            <>
              <line x1={loadX} y1={DIM_Y - 5} x2={loadX} y2={DIM_Y + 5} stroke={DIM} strokeWidth={1} />
              <line x1={loadX} y1={BEAM_Y + BEAM_H} x2={loadX} y2={DIM_Y} stroke={DIM} strokeWidth={0.8} strokeDasharray="3 3" />
              <text
                x={(PAD_L + loadX) / 2}
                y={DIM_Y + 15}
                fontSize={10.5}
                fill={MUTED}
                textAnchor="middle"
                className="tabular-nums"
              >
                a = {fmtLength(a)}
              </text>
              <text
                x={(loadX + xRight) / 2}
                y={DIM_Y + 15}
                fontSize={10.5}
                fill={MUTED}
                textAnchor="middle"
                className="tabular-nums"
              >
                b = {fmtLength(L - a)}
              </text>
            </>
          )}
          {!isPoint && (
            <text x={PAD_L + PLOT_W / 2} y={DIM_Y + 15} fontSize={10.5} fill={MUTED} textAnchor="middle" className="tabular-nums">
              L = {fmtLength(L)}
            </text>
          )}
        </g>
      </svg>
    </div>
  )
}
