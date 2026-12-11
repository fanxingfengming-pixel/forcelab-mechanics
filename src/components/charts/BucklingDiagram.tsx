import type { BucklingInput, BucklingSolution, BucklingSupportType } from '../../types/buckling'
import { fixed, fmtForce } from '../../lib/format'

const VB_W = 760
const VB_H = 310
const CX = 280
const TOP = 72
const BOTTOM = 246
const AMPLITUDE = 78
const INK = '#1E293B'
const MUTED = '#64748B'
const CRITICAL = '#EA580C'

export interface BucklingDiagramProps {
  input: BucklingInput
  solution: BucklingSolution
}

const SUPPORT_LABELS: Record<BucklingSupportType, string> = {
  pinned_pinned: '两端铰支',
  fixed_free: '一端固定一端自由',
  fixed_pinned: '一端固定一端铰支',
  fixed_fixed: '两端固定',
}

interface SupportGlyphProps {
  x: number
  y: number
  position: 'top' | 'bottom'
}

function FixedSupport({ x, y, position }: SupportGlyphProps) {
  const direction = position === 'top' ? -1 : 1
  return (
    <g stroke={INK} strokeWidth={1.4}>
      <line x1={x - 38} y1={y} x2={x + 38} y2={y} strokeWidth={2.2} />
      {Array.from({ length: 7 }, (_, index) => {
        const hatchX = x - 36 + index * 12
        return (
          <line
            key={index}
            x1={hatchX}
            y1={y}
            x2={hatchX - 8}
            y2={y + direction * 10}
          />
        )
      })}
    </g>
  )
}

function PinnedSupport({ x, y, position }: SupportGlyphProps) {
  const direction = position === 'top' ? -1 : 1
  const baseY = y + direction * 31
  return (
    <g stroke={INK} strokeWidth={1.4}>
      <path
        d={`M ${x} ${y + direction * 5} L ${x - 22} ${y + direction * 26} L ${x + 22} ${y + direction * 26} Z`}
        fill="#F8FAFC"
      />
      <circle cx={x} cy={y} r={4.2} fill="#fff" />
      <line x1={x - 33} y1={baseY} x2={x + 33} y2={baseY} strokeWidth={2} />
      {Array.from({ length: 6 }, (_, index) => {
        const hatchX = x - 30 + index * 12
        return (
          <line
            key={index}
            x1={hatchX}
            y1={baseY}
            x2={hatchX - 7}
            y2={baseY + direction * 8}
          />
        )
      })}
    </g>
  )
}

export default function BucklingDiagram({ input, solution }: BucklingDiagramProps) {
  const exceeded = input.P >= solution.criticalLoad
  const modePath = solution.modeSamples
    .map((sample, index) => {
      const x = CX + sample.normalizedDisplacement * AMPLITUDE
      const y = BOTTOM - (sample.x / input.L) * (BOTTOM - TOP)
      return `${index === 0 ? 'M' : 'L'} ${x.toFixed(2)} ${y.toFixed(2)}`
    })
    .join(' ')

  const topModeSample = solution.modeSamples[solution.modeSamples.length - 1]
  const arrowX = exceeded ? CX + topModeSample.normalizedDisplacement * AMPLITUDE : CX
  const arrowTipY = TOP - 5
  const bottomFixed = input.supportType !== 'pinned_pinned'

  return (
    <div className="relative">
      <div className="flex items-start justify-between gap-3 px-4 pt-3">
        <div className="flex items-center gap-2">
          <span className="grid h-5 w-5 place-items-center rounded bg-slate-800 text-[10px] font-semibold text-white">
            ①
          </span>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="text-[12.5px] font-semibold text-ink">压杆一阶屈曲形态</span>
              <span className="rounded border border-brand/20 bg-brand/[0.05] px-1 py-0.5 text-[9.5px] font-medium text-brand">
                M6
              </span>
            </div>
            <div className="text-[10.5px] text-slate-400">理想轴心受压 · 初始轴线为虚线 · 模态幅值仅作视觉归一化</div>
          </div>
        </div>
        <div className="shrink-0 text-right text-[10.5px] tabular-nums text-slate-500">
          <div>{SUPPORT_LABELS[input.supportType]}</div>
          <div>
            μ = {fixed(solution.effectiveLengthFactor, 2)} · λ = {fixed(solution.slenderness, 3)}
          </div>
        </div>
      </div>

      <svg viewBox={`0 0 ${VB_W} ${VB_H}`} className="block w-full select-none" role="img" aria-label="压杆一阶屈曲形态示意图">
        <line x1={96} y1={TOP} x2={96} y2={BOTTOM} stroke="#CBD5E1" strokeWidth={1} />
        <line x1={90} y1={TOP} x2={102} y2={TOP} stroke="#94A3B8" strokeWidth={1} />
        <line x1={90} y1={BOTTOM} x2={102} y2={BOTTOM} stroke="#94A3B8" strokeWidth={1} />
        <text x={82} y={(TOP + BOTTOM) / 2} fontSize={10.5} fill={MUTED} textAnchor="middle" className="tabular-nums">
          L = {fixed(input.L, 3)} m
        </text>

        {/* 未屈曲竖杆与初始轴线 */}
        <line x1={CX} y1={TOP} x2={CX} y2={BOTTOM} stroke="#CBD5E1" strokeWidth={8} strokeLinecap="round" />
        <line
          x1={CX}
          y1={TOP}
          x2={CX}
          y2={BOTTOM}
          stroke="#94A3B8"
          strokeWidth={1.2}
          strokeDasharray="5 4"
        />

        {/* 求解器一阶模态：稳定时仅作浅色虚线预览 */}
        <path
          d={modePath}
          fill="none"
          stroke={exceeded ? CRITICAL : '#94A3B8'}
          strokeWidth={exceeded ? 3.2 : 2}
          strokeOpacity={exceeded ? 1 : 0.65}
          strokeDasharray={exceeded ? undefined : '7 5'}
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* 顶部轴压力，方向始终竖直向下 */}
        <line x1={arrowX} y1={13} x2={arrowX} y2={arrowTipY - 11} stroke={CRITICAL} strokeWidth={2.2} />
        <polygon
          points={`${arrowX},${arrowTipY} ${arrowX - 6},${arrowTipY - 11} ${arrowX + 6},${arrowTipY - 11}`}
          fill={CRITICAL}
        />
        <text x={arrowX + 11} y={24} fontSize={11} fill={CRITICAL} fontWeight={600} className="tabular-nums">
          P = {fmtForce(input.P)}
        </text>

        {bottomFixed ? (
          <FixedSupport x={CX} y={BOTTOM} position="bottom" />
        ) : (
          <PinnedSupport x={CX} y={BOTTOM} position="bottom" />
        )}

        {input.supportType === 'fixed_fixed' && <FixedSupport x={CX} y={TOP} position="top" />}
        {(input.supportType === 'pinned_pinned' || input.supportType === 'fixed_pinned') && (
          <PinnedSupport x={CX} y={TOP} position="top" />
        )}
        {input.supportType === 'fixed_free' && (
          <text x={CX + 14} y={TOP + 4} fontSize={10} fill={MUTED}>
            自由端
          </text>
        )}

        <g className="tabular-nums">
          <text x={452} y={91} fontSize={11} fill={MUTED}>
            当前轴压力
          </text>
          <text x={452} y={111} fontSize={15} fill={INK} fontWeight={600}>
            P = {fmtForce(input.P)}
          </text>
          <text x={452} y={139} fontSize={11} fill={MUTED}>
            欧拉临界力
          </text>
          <text x={452} y={159} fontSize={15} fill="#0284C7" fontWeight={600}>
            P_cr = {fmtForce(solution.criticalLoad)}
          </text>
          <line x1={452} y1={176} x2={704} y2={176} stroke="#E2E8F0" strokeWidth={1} />
          <text x={452} y={201} fontSize={12} fill={exceeded ? CRITICAL : MUTED} fontWeight={exceeded ? 600 : 400}>
            {exceeded ? '已超临界荷载 P_cr' : 'P < P_cr · 浅色虚线为屈曲形态预览'}
          </text>
          <text x={452} y={228} fontSize={10.5} fill={MUTED}>
            一阶屈曲示意形态（非真实大变形比例）
          </text>
          <text x={452} y={247} fontSize={9.5} fill="#94A3B8">
            不表示初始缺陷、塑性或后屈曲响应
          </text>
        </g>

        <text x={CX} y={303} fontSize={9.5} fill="#94A3B8" textAnchor="middle" className="tabular-nums">
          d = {fixed(input.d * 1e3, 1)} mm · l_e = {fixed(solution.effectiveLength, 3)} m
        </text>
      </svg>
    </div>
  )
}
